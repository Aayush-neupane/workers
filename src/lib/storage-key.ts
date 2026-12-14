import { AppError } from "./errors.ts";

/** Storage keys are server-generated, never user supplied. This rejects anything
 * that could escape the upload root if a key ever comes from the URL. */
export function assertSafeStorageKey(key: string): void {
  if (!key || key.startsWith("/") || key.startsWith("\\")) {
    throw new AppError("FORBIDDEN", "That file does not exist.", 404);
  }

  let decoded = key;
  // Decode repeatedly so double-encoded traversal ("%252e%252e%252f") is
  // caught too; every layer must stay a plain relative path.
  for (let round = 0; round < 3; round += 1) {
    if (/[\u0000-\u001F\u007F\\]/.test(decoded) || /^[a-zA-Z]:/.test(decoded)) {
      throw new AppError("FORBIDDEN", "That file does not exist.", 404);
    }
    if (decoded.split("/").some((segment) => segment === "..")) {
      throw new AppError("FORBIDDEN", "That file does not exist.", 404);
    }
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      throw new AppError("FORBIDDEN", "That file does not exist.", 404);
    }
    if (next === decoded) break;
    decoded = next;
  }
}

/** Magic-byte sniffing for the upload types storage accepts (plus GIF). */
export function sniffContentType(bytes: Uint8Array): string | null {
  const startsWith = (prefix: readonly number[], offset = 0) =>
    bytes.length >= offset + prefix.length &&
    prefix.every((byte, index) => bytes[offset + index] === byte);

  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  if (startsWith([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  return null;
}
