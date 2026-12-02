/** Display helpers that never leak a full phone number into the UI. */

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `${digits.slice(0, 2)}••••${digits.slice(-2)}`;
}

export function displayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
}
