/**
 * Public photography. Every file is local so the site never waits on a
 * third-party host. Category photos are reused where a service has no
 * dedicated shoot yet.
 */
export const photos = {
  hero: "/images/hero-home.jpg",
  closing: "/images/closing-home.jpg",
  forPros: "/images/for-pros.jpg",
  about: "/images/about-damak.jpg",
  contact: "/images/contact-office.jpg",
  resourcePrices: "/images/resource-prices.jpg",
  resourceBooking: "/images/resource-booking-phone.jpg",
  resourceAnswers: "/images/resource-answers.jpg",
  projectRefresh: "/images/project-refresh.jpg",
} as const;

export const categoryPhotos: Record<string, string> = {
  electrical: "/images/category-electrical.jpg",
  plumbing: "/images/category-plumbing.jpg",
  cleaning: "/images/category-cleaning.jpg",
  appliance: "/images/category-appliance.jpg",
  painting: "/images/category-painting.jpg",
  carpentry: "/images/category-carpentry.jpg",
};

export function categoryPhoto(slug: string): string {
  return categoryPhotos[slug] ?? photos.hero;
}

/**
 * One photo per service where a distinct shot exists. Unknown services fall
 * back to their category photo.
 */
export const servicePhotos: Record<string, string> = {
  "ceiling-fan-installation": "/images/service-ceiling-fan.jpg",
  "switchboard-repair": "/images/service-electrical-panel.jpg",
  "new-light-point-wiring": "/images/service-electrical-wiring.jpg",
  "tap-and-mixer-repair": "/images/category-plumbing.jpg",
  "toilet-flush-repair": "/images/service-plumbing-pipes.jpg",
  "2bhk-deep-clean": "/images/category-cleaning.jpg",
  "kitchen-deep-clean": "/images/service-cleaning-kitchen.jpg",
  "bathroom-deep-clean": "/images/service-cleaning-bath.jpg",
  "washing-machine-repair": "/images/service-appliance-washer.jpg",
  "refrigerator-repair": "/images/category-appliance.jpg",
  "one-room-repaint": "/images/category-painting.jpg",
  "wall-putty-and-touch-up": "/images/service-painting-room.jpg",
  "door-lock-replacement": "/images/category-carpentry.jpg",
  "furniture-assembly": "/images/service-carpentry-plane.jpg",
};

export function servicePhoto(slug: string, categorySlug?: string): string {
  return servicePhotos[slug] ?? (categorySlug ? categoryPhoto(categorySlug) : photos.hero);
}
