/** Display helpers that never leak a full phone number into the UI. */

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 2) return "••••";
  return `••••${digits.slice(-2)}`;
}
