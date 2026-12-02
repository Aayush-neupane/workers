/**
 * English copy for the app shell and catalog. Components never hardcode
 * strings, so a Nepali dictionary can mirror this file later.
 */
export const en = {
  home: {
    headline: "Ramro Sewa, Sajilo Jeevan.",
    subhead: "Verified pros in Damak. Fixed prices. Cash on completion.",
    searchPlaceholder: "What do you need help with?",
    searchLabel: "Search services",
    searchAction: "Search",
    trust: ["Invited pros", "Document-checked", "Completion code"],
    categoriesEyebrow: "Categories",
    categoriesTitle: "What do you need done?",
  },
  catalog: {
    eyebrow: "Damak · Wards 1–10",
    title: "Services in Damak",
    intro: "Fixed prices, verified pros, cash on completion. Book a two-hour slot.",
    popularTitle: "Popular in Damak",
    popularEyebrow: "Most booked",
    browseAll: "Browse all services",
    searchLabel: "Search services",
    searchPlaceholder: "Search by service or category",
    searchAction: "Search",
    allCategories: "All",
    resultCount: "{count} services",
    noResultsTitle: "No services matched “{query}”",
    noResultsBody: "Try a shorter word, a category, or browse everything below.",
    clearSearch: "Clear search",
    browseCategories: "Browse categories",
  },
  service: {
    included: "What is included",
    notIncluded: "Not included",
    bring: "Have ready",
    duration: "Takes about",
    book: "Book this service",
    aboutTitle: "About this service",
    priceNote: "Final price is confirmed on the booking review step.",
    startingNote: "The base price covers standard work. Extras are quoted first.",
    quoteNote: "A pro inspects first, then you approve the quote.",
  },
  booking: {
    placeholderTitle: "Booking opens in the next milestone",
    placeholderBody:
      "Service selection, slot picker and address arrive with M3. The price below is the catalog price, not a reservation.",
    backToService: "Back to service",
  },
  bookings: {
    heading: "Your bookings",
    empty: "No bookings yet. Start with a service above.",
  },
  alerts: {
    heading: "Alerts",
    empty: "No alerts yet. Booking updates will appear here.",
  },
  account: {
    heading: "Your account",
    signedOut: "Sign in with your phone number. Phone sign-in arrives in M2.",
  },
  nav: {
    home: "Home",
    bookings: "Bookings",
    alerts: "Alerts",
    account: "Me",
  },
  breadcrumb: {
    home: "Home",
    services: "Services",
  },
  footer: {
    rights: "Sajilo Damak. A DMK Group product.",
  },
} as const;

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ""));
}
