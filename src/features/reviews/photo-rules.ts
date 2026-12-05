export const MAX_REVIEW_PHOTOS = 3;
export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Photos ride on the review's status: only APPROVED reviews show photos. */
export function reviewPhotosVisible(status: string): boolean {
  return status === "APPROVED";
}
