import Link from "next/link";
import { Logo } from "@/components/site/Logo";
import { site } from "@/content/site";

// Header and footer without store links: used by checkout (footer only), and
// by the pages that stay public while the store is closed.

export function SimpleHeader() {
  return (
    <header className="border-b border-hairline">
      <div className="mx-auto flex h-16 max-w-290 items-center px-4 sm:px-6 lg:h-20">
        <Logo />
      </div>
    </header>
  );
}

const LEGAL_LINKS = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms & Conditions", href: "/terms" },
];

export function SimpleFooter() {
  return (
    <footer className="border-t border-hairline bg-forest-deep/80">
      <div className="mx-auto flex max-w-290 flex-col gap-3 px-4 py-6 font-sans text-sm text-sage-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <nav aria-label="Legal">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="rounded-sm text-cream underline decoration-gold/50 underline-offset-4 transition-colors duration-150 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p>
          &copy; {new Date().getFullYear()} {site.brand}
        </p>
      </div>
    </footer>
  );
}
