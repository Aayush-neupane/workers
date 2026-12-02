/**
 * English copy for the shell. Components never hardcode strings, so a Nepali
 * dictionary can mirror this file later.
 */
export const en = {
  home: {
    headline: "Ramro Sewa, Sajilo Jeevan.",
    subhead: "Verified pros in Damak. Fixed prices. Cash on completion.",
    searchPlaceholder: "What do you need help with?",
    searchLabel: "Search services",
    trust: [
      "Invited pros",
      "Document-checked",
      "Completion code",
    ],
    emptyHeading: "Catalog is on its way",
    emptyBody:
      "Services, prices and search arrive in the next milestone. The foundation is live.",
  },
  bookings: {
    heading: "Your bookings",
    empty: "No bookings yet. Start with a service above.",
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
  alerts: {
    heading: "Alerts",
    empty: "No alerts yet. Booking updates will appear here.",
  },
  actions: {
    book: "Book this service",
  },
  footer: {
    rights: "Sajilo Damak. A DMK Group product.",
  },
} as const;
