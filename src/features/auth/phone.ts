/** Pure phone helpers, shared by the server, the client and tests. */

export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  const local = digits.startsWith("977") ? digits.slice(3) : digits;
  if (!/^9[6-8]\d{8}$/.test(local)) return null;
  return local;
}
