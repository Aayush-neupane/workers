/** Brand name, tagline and public links. A rename edits this one file. */
export const brand = {
  name: "Sajilo Damak",
  tagline: "Ramro Sewa, Sajilo Jeevan",
  promise: "Verified pros. Fixed prices. A code you control.",
  shortDescription: "Verified pros in Damak. Fixed prices. Cash on completion.",
  city: "Damak",
  supportPhone: "9800000000",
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
