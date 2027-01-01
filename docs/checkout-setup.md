# Checkout: setup and operation

Checkout is **cash on delivery (COD) only**. The server prices each order,
stores it in Supabase, and copies it to the owner's private Google Sheet
through a signed Apps Script web app (see `docs/cod-apps-script.md`).

| `CHECKOUT_MODE` | `/checkout` | `/checkout/test` |
| --- | --- | --- |
| `test` | Closed ("Ordering is not open yet"), links to the test path | Test orders, `AD-T-…`, sheet tab "Test orders" |
| `live` | Real COD orders, `AD-L-…`, sheet tab "COD Orders" | Does not exist (404) |
| unset or other | Closed | Does not exist (404) |

`live` works only when all of these are true. If one is missing, checkout is
closed; it never falls back to test.

- every product in `content/site.ts` has a confirmed `priceMinor`;
- `content/launch.ts` has the delivery rule, delivery terms, returns terms and
  a store contact;
- the database and the order sheet are both configured.

**Online payment is switched off in code** (`ONLINE_PAYMENT_ENABLED` in
`lib/server/config.ts`) in every mode: no PayMongo client is created, the
order endpoint refuses `online`, and the webhook answers 503. The PayMongo
code, database history and test-key-only rule are kept. `live` never enables
PayMongo.

`site.commerce` stays `false`. Checkout does not depend on it.

## How it behaves

- The browser sends only product handles and quantities. The server reprices
  every line from `lib/catalog.ts`, rejects any client-supplied price field,
  unknown product, duplicate line or quantity outside 1–10, and refuses the
  order if the subtotal or total differs from the quote the customer saw.
- An order and its immutable item snapshots are written in one transaction
  **before** anything is sent to Google. Each checkout attempt carries an
  idempotency key, so a double click, a retry or the same order submitted again
  after a refresh returns the same order. The browser keeps the key for the tab
  with a SHA-256 of the order, never the typed details.
- COD: the order is recorded as `cod_pending` / `awaiting_confirmation`
  (unpaid). The same transaction queues a sheet sync job. The server delivers
  it as a signed request to the owner's Apps Script, and completes the job
  only on a JSON acknowledgement for the same order ID. If the sheet is
  unreachable or not configured, the order stays in the database, the job is
  retried with backoff, and the status page says the store's order list has
  not been updated yet.
- Accepted items leave the bag only after the order is durably recorded. Buy
  now never changes the bag.
- Delivery fees come from `content/launch.ts`: one fee for everywhere, or a fee
  per list of provinces. An unlisted province is refused. While there is no
  rule, test orders are recorded with `shipping_minor = null`, and the server
  and database both refuse live orders.
- Customer details never appear in logs. Logs carry order references and
  error kinds only.

## Environment variables (names only)

Set these in Vercel, Production and/or Preview, as **server** variables. Never
use a `NEXT_PUBLIC_` prefix, and never commit values. `.env.example` lists the
same names.

| Name | Purpose |
| --- | --- |
| `CHECKOUT_MODE` | `test` or `live`; see the table at the top. Anything else closes checkout. |
| `SITE_URL` | Public origin used for PayMongo success/cancel URLs, e.g. `https://<your-domain>`. Defaults to the request origin. |
| `SUPABASE_URL` | Must be `https://brrydhnpwkfejehksdkn.supabase.co`. Any other project is refused. |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role (or `sb_secret_…`) key. Server only. |
| `PAYMONGO_SECRET_KEY` | Not used while online payment is switched off. Only a **test** key `sk_test_…` is ever accepted. |
| `PAYMONGO_WEBHOOK_SECRET` | Secret returned when the test webhook is created. |
| `PAYMONGO_PAYMENT_METHOD_TYPES` | Optional comma list. Default: `qrph,card,gcash,paymaya`. Use only methods enabled on the account. |
| `COD_SHEET_APPS_SCRIPT_URL` | The owner's Apps Script web app URL, ending in `/exec`. `/dev` is refused. |
| `COD_SHEET_SIGNING_SECRET` | Shared HMAC secret, at least 32 characters. It must match the script's `COD_SIGNING_SECRET` property. |
| `CRON_SECRET` | Bearer secret for `/api/internal/sheet-sync`, the retry endpoint. Vercel Cron sends it automatically. |

## 1. Supabase migration (project `brrydhnpwkfejehksdkn` only)

Migration: `supabase/migrations/20261021120000_checkout_foundation.sql`. It is
additive: four tables, a view and RPC functions in `public`, with RLS enabled,
no policies, and anon/authenticated privileges revoked.

```sh
supabase link --project-ref brrydhnpwkfejehksdkn
supabase db push --dry-run   # review: only 20261021120000_checkout_foundation
supabase db push
```

Before pushing, confirm the linked ref is `brrydhnpwkfejehksdkn`. Never link or
push to any other project.

## 2. PayMongo sandbox (not in use)

For reference only: none of this takes effect while `ONLINE_PAYMENT_ENABLED`
is `false`.

1. In the PayMongo dashboard, in **test mode**, copy the `sk_test_…` secret key
   into `PAYMONGO_SECRET_KEY`.
2. Create a webhook pointing to `https://<SITE_URL>/api/paymongo/webhook` for
   the event `checkout_session.payment.paid`, either in the dashboard (test
   mode) or with `POST /v1/webhooks` using the test key. Store the returned
   secret in `PAYMONGO_WEBHOOK_SECRET`.
3. Place a test order and complete it with PayMongo's test payment details.
   The status page shows "Test payment confirmed" only after the webhook or
   the server-side session lookup confirms payment.

Signature checks follow PayMongo's documented scheme. The
`Paymongo-Signature` header has the form `t=…,te=…,li=…`, and the signature
is HMAC-SHA256 of `"{t}.{raw body}"` with the webhook secret, compared to
`te`. Events signed for live mode are refused.

## 3. Google Sheet (COD orders)

Follow `docs/cod-apps-script.md`: bind the script in
`apps-script/cod-orders/` to the owner's private sheet, set its
`COD_SIGNING_SECRET` script property, deploy it as a web app (execute as the
owner, access "Anyone"), and set `COD_SHEET_APPS_SCRIPT_URL`,
`COD_SHEET_SIGNING_SECRET` and `CRON_SECRET` in Vercel. The sheet itself stays
private.

Retries: each new COD order triggers a background delivery attempt for every
queued job. `vercel.json` also registers a daily Vercel Cron call to the retry
endpoint, which is once a day on the Hobby plan. You can also call
`/api/internal/sheet-sync` by hand with `Authorization: Bearer <CRON_SECRET>`.

## Test-mode operation

- References look like `AD-T-XXXXXXXX`. `T` marks test orders, and test rows
  show `TEST` in the sheet's "Test orders" tab.
- Test orders are never counted as sales (see below).
- For a check, use the name `TEST — DO NOT FULFILL`, an `example.invalid`
  email and a dummy address.
- To switch checkout off, unset `CHECKOUT_MODE` and redeploy.

## Sold counts (future)

No sold or review counts are shown, because none exist. When they are added,
they must use `public.product_sold_units` (mirrored in `lib/checkout/sold.ts`).
That view counts units on **live** orders only, either paid online or COD
collected/delivered, and excludes cancelled, refunded and returned orders.
Test orders never count.

## Opening real COD orders

1. Update the Apps Script to the current `Code.gs` and deploy it as a new
   version, then check it (`docs/cod-apps-script.md`, "Updating the script").
   Do this **first**: the older script refuses live orders, which would then
   wait in the queue.
2. Set each product's confirmed `priceMinor` in `content/site.ts`, and fill in
   `content/launch.ts`, both from the owner's confirmed values only. Merge
   through a pull request.
3. Set `CHECKOUT_MODE=live` in Vercel (Production) and redeploy.
4. Check that `/checkout` shows "Place COD order" with the right fee and total.

To close ordering again, set `CHECKOUT_MODE` to `test` (or unset it) and
redeploy. Orders already saved are still delivered to the sheet.

Net contents (`size`) are not confirmed either. They do not block ordering;
the shop simply does not show them.

Online payment needs its own later change: PayMongo activation, live-key
support and a security review.
