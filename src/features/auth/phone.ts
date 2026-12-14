/** Pure phone helpers, shared by the server, the client and tests. */

export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  // Only a 13-digit international number carries the 977 prefix; a 10-digit
  // number may legitimately start with 977 and must be kept intact.
  const local = digits.length === 13 && digits.startsWith("977") ? digits.slice(3) : digits;
  if (!/^9[6-8]\d{8}$/.test(local)) return null;
  return local;
}
