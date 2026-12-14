import { buttonClasses } from "@/components/ui/button";
// Local copy of the pure phone/link logic (lib/whatsapp-rules imports
// node:crypto, unsafe in a client component). Keep in sync with that file.
function toWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `977${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `977${digits.slice(1)}`;
  return digits;
}
function whatsAppLink(phone: string, text?: string): string {
  const base = `https://wa.me/${toWhatsAppPhone(phone)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/** Renders only when a real support WhatsApp number is configured. */
export function WhatsAppSupportLink({ label }: { label: string }) {
  const phone = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
  if (!phone) return null;
  return (
    <a
      href={whatsAppLink(phone, "Namaste, I need help with a Sajilo DMK booking.")}
      target="_blank"
      rel="noreferrer"
      className={buttonClasses("secondary", "sm") + " w-fit"}
    >
      {label}
    </a>
  );
}
