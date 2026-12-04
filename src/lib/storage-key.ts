import { AppError } from "./errors.ts";

/** Storage keys are server-generated, never user supplied. This rejects anything
 * that could escape the upload root if a key ever comes from the URL. */
export function assertSafeStorageKey(key: string): void {
  if (!key || key.startsWith("/") || key.includes("..") || key.includes("\\")) {
    throw new AppError("FORBIDDEN", "That file does not exist.", 404);
  }
}
