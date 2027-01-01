/**
 * @OnlyCurrentDoc
 *
 * AuraDerm — cash-on-delivery order receiver (Google Apps Script web app).
 *
 * The AuraDerm server (never a browser) POSTs one signed envelope per COD
 * order. This script verifies it and appends exactly one row per order ID to
 * the owner's private sheet. Setup: docs/cod-apps-script.md.
 *
 * Envelope (the request body, JSON):
 *   { "v": 1, "ts": "<unix seconds>", "sig": "<hex>", "payload": "<JSON text>" }
 * where sig = hex(HMAC-SHA256(secret, ts + "." + payload)) over UTF-8 bytes.
 * Apps Script does not expose request headers to doPost(e), so the timestamp
 * and signature travel in the body, and the payload is signed exactly as the
 * serialized text that was sent.
 *
 * Test and real orders never share a tab. The payload's mode and the order ID
 * prefix must agree, and together they pick the destination:
 *   mode "test", AD-T-…  →  "Test orders"
 *   mode "live", AD-L-…  →  "COD Orders" (real orders to deliver)
 * Any other mode or a mismatched pair is refused. "live" means a real
 * cash-on-delivery order; this script has nothing to do with online payment.
 *
 * A payload of { "action": "info" } (signed) answers with this script's
 * release number and accepted modes, and writes nothing.
 *
 * A payload of { "action": "lookup", "orderId": "AD-T-…" } (signed the same
 * way) writes nothing: it reports the rows holding that order ID and a SHA-256
 * digest of each row, so an operator can confirm exactly one row exists and
 * that a replay left it unchanged, without reading any customer details.
 *
 * Script Properties (Project Settings → Script properties):
 *   COD_SIGNING_SECRET  required; the same value as the server's
 *                       COD_SHEET_SIGNING_SECRET (at least 32 characters).
 *   ORDERS_TAB          optional name for the test tab; defaults to
 *                       "Test orders". It can never be "COD Orders".
 *
 * The script must be bound to the owner's sheet (Extensions → Apps Script in
 * that sheet). @OnlyCurrentDoc limits it to that one spreadsheet.
 */

var COD = {
  VERSION: 1,
  RELEASE: 2,
  DEFAULT_TEST_TAB: "Test orders",
  LIVE_TAB: "COD Orders",
  MAX_BODY_CHARS: 16384,
  MAX_PAYLOAD_CHARS: 12288,
  MAX_AGE_SECONDS: 300,
  MAX_FUTURE_SECONDS: 60,
  LOCK_WAIT_MS: 20000,
  MIN_SECRET_CHARS: 32,
  // Staff-only columns, last on both tabs: never written or overwritten here.
  STAFF_COLUMNS: ["Staff Status", "Staff Notes"],
  TEST_COLUMNS: [
    "Order ID",
    "Created At",
    "Mode",
    "Order Status",
    "Payment Method",
    "Payment Status",
    "Customer Name",
    "Mobile",
    "Email",
    "Street Address",
    "Barangay",
    "City",
    "Province",
    "Postal Code",
    "Items",
    "Total Quantity",
    "Currency",
    "Subtotal",
    "Delivery Fee",
    "Total",
    "Delivery Notes",
  ],
  LIVE_COLUMNS: [
    "Order ID",
    "Created At",
    "Customer",
    "Mobile",
    "Email",
    "Complete Address",
    "Delivery Notes",
    "Items",
    "Total Quantity",
    "Subtotal",
    "Delivery Fee",
    "Total Due",
    "Payment Method",
    "Payment Status",
    "Fulfillment Status",
  ],
};

// The server's references: AD-T- (test) or AD-L- (live) plus 8 characters
// from an alphabet without 0/O/1/I.
var ORDER_ID = /^AD-([TL])-[A-HJ-NP-Z2-9]{8}$/;
var MONEY = /^\d{1,9}\.\d{2}$/;

function doPost(e) {
  var orderId = null;
  try {
    var body = e && e.postData && typeof e.postData.contents === "string" ? e.postData.contents : "";
    if (!body || body.length > COD.MAX_BODY_CHARS) return reply_({ ok: false, error: "invalid_request" });

    var secret = PropertiesService.getScriptProperties().getProperty("COD_SIGNING_SECRET");
    if (!secret || secret.length < COD.MIN_SECRET_CHARS) return reply_({ ok: false, error: "not_configured" });

    var envelope = parseJson_(body);
    if (!envelope || envelope.v !== COD.VERSION) return reply_({ ok: false, error: "invalid_request" });
    var ts = envelope.ts;
    var sig = envelope.sig;
    var payloadText = envelope.payload;
    if (typeof ts !== "string" || !/^\d{9,11}$/.test(ts)) return reply_({ ok: false, error: "invalid_request" });
    if (typeof sig !== "string" || !/^[0-9a-f]{64}$/.test(sig)) return reply_({ ok: false, error: "unauthorized" });
    if (typeof payloadText !== "string" || payloadText.length > COD.MAX_PAYLOAD_CHARS) {
      return reply_({ ok: false, error: "invalid_request" });
    }

    // Authenticate before looking at the payload at all.
    if (!constantTimeEqual_(hmacHex_(ts + "." + payloadText, secret), sig)) {
      return reply_({ ok: false, error: "unauthorized" });
    }
    var age = Math.floor(Date.now() / 1000) - Number(ts);
    if (age > COD.MAX_AGE_SECONDS || age < -COD.MAX_FUTURE_SECONDS) {
      return reply_({ ok: false, error: "stale_request" });
    }

    var payload = parseJson_(payloadText);
    if (payload && payload.action === "info") {
      return reply_({ ok: true, result: "info", release: COD.RELEASE, modes: ["test", "live"] });
    }
    if (payload && payload.action === "lookup") {
      if (!modeOfId_(payload.orderId)) return reply_({ ok: false, error: "invalid_request" });
      return reply_(lookup_(payload.orderId));
    }
    var check = validatePayload_(payload);
    if (!check.ok) return reply_({ ok: false, error: check.error });
    orderId = payload.orderId;

    return reply_(appendOnce_(payload));
  } catch (err) {
    // Error kind only: never the payload or customer details.
    console.error("cod-orders: " + (err && err.name ? err.name : "Error") + (orderId ? " for " + orderId : ""));
    return reply_({ ok: false, error: "server_error" });
  }
}

/** Run once from the editor to create both tabs with their header rows. */
function setupOrdersTab() {
  var lock = LockService.getScriptLock();
  lock.waitLock(COD.LOCK_WAIT_MS);
  try {
    ordersSheet_("test");
    ordersSheet_("live");
  } finally {
    lock.releaseLock();
  }
}

function appendOnce_(payload) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(COD.LOCK_WAIT_MS)) return { ok: false, error: "busy" };
  try {
    var sheet = ordersSheet_(payload.mode);
    var existing = findOrderRow_(sheet, payload.orderId);
    if (existing) {
      // Already recorded: acknowledge again, change nothing (staff columns
      // and any edits stay as they are).
      return { ok: true, orderId: payload.orderId, result: "duplicate", row: existing };
    }
    var row = sheet.getLastRow() + 1;
    var values = payload.mode === "live" ? liveRow_(payload) : testRow_(payload);
    var range = sheet.getRange(row, 1, 1, values.length);
    // Plain-text format first, so leading zeros survive and nothing is parsed
    // as a number, date or formula.
    range.setNumberFormat("@");
    range.setValues([values.map(literal_)]);
    SpreadsheetApp.flush();
    return { ok: true, orderId: payload.orderId, result: "created", row: row };
  } finally {
    lock.releaseLock();
  }
}

function lookup_(orderId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(COD.LOCK_WAIT_MS)) return { ok: false, error: "busy" };
  try {
    var mode = modeOfId_(orderId);
    var sheet = ordersSheet_(mode);
    var written = columns_(mode).length;
    var last = sheet.getLastRow();
    var matches =
      last < 2
        ? []
        : sheet.getRange(2, 1, last - 1, 1).createTextFinder(orderId).matchCase(true).matchEntireCell(true).findAll();
    var rows = matches.map(function (m) {
      var values = sheet.getRange(m.getRow(), 1, 1, written + COD.STAFF_COLUMNS.length).getDisplayValues()[0];
      return {
        row: m.getRow(),
        digest: sha256Hex_(JSON.stringify(values)),
        staffFilled: values.slice(written).some(function (v) {
          return v !== "";
        }),
      };
    });
    return { ok: true, orderId: orderId, result: "lookup", rows: rows };
  } finally {
    lock.releaseLock();
  }
}

/** "test" or "live" from a well-formed order ID, otherwise null. */
function modeOfId_(orderId) {
  var match = typeof orderId === "string" ? ORDER_ID.exec(orderId) : null;
  return match ? (match[1] === "L" ? "live" : "test") : null;
}

/** The columns this script writes, without the staff columns. */
function columns_(mode) {
  return mode === "live" ? COD.LIVE_COLUMNS : COD.TEST_COLUMNS;
}

function tabName_(mode) {
  if (mode === "live") return COD.LIVE_TAB;
  var name = PropertiesService.getScriptProperties().getProperty("ORDERS_TAB") || COD.DEFAULT_TEST_TAB;
  // Sheet names ignore case; test orders must never reach the live tab.
  if (name.trim().toLowerCase() === COD.LIVE_TAB.toLowerCase()) throw new Error("ORDERS_TAB names the live tab");
  return name;
}

function ordersSheet_(mode) {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("Not bound: create this script from the sheet (Extensions → Apps Script)");
  var name = tabName_(mode);
  var written = columns_(mode);
  var sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    var columns = written.concat(COD.STAFF_COLUMNS);
    var header = sheet.getRange(1, 1, 1, columns.length);
    header.setNumberFormat("@");
    header.setValues([columns]);
    header.setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (mode === "live") {
    // Columns that were moved or renamed would put an address under the wrong
    // heading. Refuse instead: the order stays queued on the server.
    var found = sheet.getRange(1, 1, 1, written.length).getDisplayValues()[0];
    if (found.join("|") !== written.join("|")) throw new Error("COD Orders header row changed");
  }
  return sheet;
}

function findOrderRow_(sheet, orderId) {
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var match = sheet
    .getRange(2, 1, last - 1, 1)
    .createTextFinder(orderId)
    .matchCase(true)
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : null;
}

function itemsText_(p) {
  return p.items
    .map(function (i) {
      return i.quantity + " × " + i.name + " @ " + i.unitPrice;
    })
    .join("; ");
}

/** One row of "COD Orders": what staff need to confirm and deliver an order. */
function liveRow_(p) {
  var a = p.address;
  return [
    p.orderId,
    // Store time, so staff don't have to convert from UTC.
    Utilities.formatDate(new Date(p.createdAt), "Asia/Manila", "yyyy-MM-dd HH:mm"),
    p.customer.name,
    p.customer.mobile,
    p.customer.email,
    [a.street, /^(brgy|barangay)\b/i.test(a.barangay) ? a.barangay : "Brgy. " + a.barangay, a.city, a.province, a.postalCode].filter(Boolean).join(", "),
    a.notes,
    itemsText_(p),
    String(p.totalQuantity),
    p.subtotal,
    p.deliveryFee,
    p.total,
    "Cash on delivery",
    "Unpaid",
    "Awaiting confirmation",
  ];
}

function testRow_(p) {
  var deliveryKnown = p.deliveryFee !== null;
  return [
    p.orderId,
    p.createdAt,
    "TEST",
    p.orderStatus,
    "Cash on delivery",
    p.paymentStatus,
    p.customer.name,
    p.customer.mobile,
    p.customer.email,
    p.address.street,
    p.address.barangay,
    p.address.city,
    p.address.province,
    p.address.postalCode,
    itemsText_(p),
    String(p.totalQuantity),
    p.currency,
    p.subtotal,
    // Never "Free": an unconfigured delivery charge is unknown.
    deliveryKnown ? p.deliveryFee : "Unknown (not configured)",
    deliveryKnown ? p.total : p.total + " + delivery (unknown)",
    p.address.notes,
  ];
}

/**
 * Text that starts like a formula is prefixed with an apostrophe, so it is
 * stored literally even if the cell format were changed later.
 */
function literal_(value) {
  var text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

function validatePayload_(p) {
  var invalid = { ok: false, error: "invalid_request" };
  if (!p || typeof p !== "object") return invalid;
  if (p.mode !== "test" && p.mode !== "live") return { ok: false, error: "mode_not_allowed" };
  var idMode = modeOfId_(p.orderId);
  if (!idMode) return invalid;
  if (idMode !== p.mode) return { ok: false, error: "mode_not_allowed" };
  if (!text_(p.createdAt, 40) || isNaN(Date.parse(p.createdAt))) return invalid;
  if (!text_(p.orderStatus, 40) || !text_(p.paymentStatus, 40)) return invalid;
  if (p.paymentMethod !== "cod" || p.currency !== "PHP") return invalid;

  // A real order reaches the sheet only as a new, unpaid COD order with a
  // known delivery fee.
  if (p.mode === "live") {
    if (p.paymentStatus !== "cod_pending" || p.orderStatus !== "awaiting_confirmation") return invalid;
    if (p.deliveryFee === null) return invalid;
  }

  var c = p.customer;
  if (!c || !text_(c.name, 100) || !text_(c.email, 254)) return invalid;
  if (typeof c.mobile !== "string" || !/^09\d{9}$/.test(c.mobile)) return invalid;

  var a = p.address;
  if (!a || !text_(a.street, 200) || !text_(a.barangay, 100) || !text_(a.city, 100) || !text_(a.province, 100)) {
    return invalid;
  }
  if (typeof a.postalCode !== "string" || !/^(\d{4})?$/.test(a.postalCode)) return invalid;
  if (typeof a.notes !== "string" || a.notes.length > 300) return invalid;

  if (!Array.isArray(p.items) || p.items.length < 1 || p.items.length > 20) return invalid;
  var quantity = 0;
  var subtotal = 0;
  for (var n = 0; n < p.items.length; n++) {
    var item = p.items[n];
    if (!item || !text_(item.name, 120)) return invalid;
    if (typeof item.quantity !== "number" || item.quantity % 1 !== 0 || item.quantity < 1 || item.quantity > 10) {
      return invalid;
    }
    if (!MONEY.test(item.unitPrice) || !MONEY.test(item.lineTotal)) return invalid;
    if (cents_(item.unitPrice) * item.quantity !== cents_(item.lineTotal)) return invalid;
    quantity += item.quantity;
    subtotal += cents_(item.lineTotal);
  }
  if (p.totalQuantity !== quantity) return invalid;
  if (!MONEY.test(p.subtotal) || cents_(p.subtotal) !== subtotal) return invalid;
  if (p.deliveryFee !== null && !MONEY.test(p.deliveryFee)) return invalid;
  if (!MONEY.test(p.total) || cents_(p.total) !== subtotal + (p.deliveryFee === null ? 0 : cents_(p.deliveryFee))) {
    return invalid;
  }
  return { ok: true };
}

function text_(value, max) {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function cents_(money) {
  var parts = money.split(".");
  return Number(parts[0]) * 100 + Number(parts[1]);
}

function hmacHex_(message, secret) {
  return hex_(Utilities.computeHmacSha256Signature(message, secret, Utilities.Charset.UTF_8));
}

function sha256Hex_(text) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

function hex_(bytes) {
  var hex = "";
  for (var n = 0; n < bytes.length; n++) {
    var b = bytes[n] & 0xff;
    hex += (b < 16 ? "0" : "") + b.toString(16);
  }
  return hex;
}

/** Compares every character, so timing does not reveal where they differ. */
function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var n = 0; n < a.length; n++) diff |= a.charCodeAt(n) ^ b.charCodeAt(n);
  return diff === 0;
}

function parseJson_(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    return null;
  }
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
