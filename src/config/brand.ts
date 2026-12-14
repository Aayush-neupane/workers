/** Brand name, tagline and public links. A rename edits this one file. */

// NEXT_PUBLIC_SUPPORT_PHONE (validated in lib/env when set) wins in
// production builds; the literal below is the local-dev fallback. Pages
// render `+977${supportPhone}`, so this stays a bare 10-digit number.
function resolveSupportPhone(): string {
  const raw = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() ?? "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 13 && digits.startsWith("977")) return digits.slice(3);
  return "9800000000";
}

/** Brand name, tagline and public links. A rename edits this one file. */
export const brand = {
  name: "Sajilo DMK",
  tagline: "Ramro Sewa, Sajilo Jeevan",
  promise: "Verified pros. Fixed prices. A code you control.",
  shortDescription: "Verified pros in Damak. Fixed prices. Cash on completion.",
  city: "Damak",
  supportPhone: resolveSupportPhone(),
} as const;

export const navigation = {
  marketing: [
    { href: "/services", label: "Services" },
    { href: "/how-it-works", label: "How it works" },
    { href: "/for-pros", label: "For pros" },
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
  ],
  customer: [
    { href: "/", labelKey: "home", icon: "home" },
    { href: "/services", labelKey: "services", icon: "services" },
    { href: "/bookings", labelKey: "bookings", icon: "bookings" },
    { href: "/alerts", labelKey: "alerts", icon: "alerts" },
    { href: "/account", labelKey: "account", icon: "account" },
  ],
  publicTabs: [
    { href: "/", labelKey: "home", icon: "home" },
    { href: "/services", labelKey: "services", icon: "services" },
    { href: "/bookings", labelKey: "bookings", icon: "bookings" },
    { href: "/account", labelKey: "accountShort", icon: "account" },
  ],
} as const;
