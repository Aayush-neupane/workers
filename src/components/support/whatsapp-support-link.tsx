import { buttonClasses } from "@/components/ui/button";
import { whatsAppLink } from "@/lib/whatsapp-rules";

/** Renders only when a real support WhatsApp number is configured. */
export function WhatsAppSupportLink({ label }: { label: string }) {
  const phone = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
  if (!phone) return null;
  return (
    <a
      href={whatsAppLink(phone, "Namaste, I need help with a Sajilo Damak booking.")}
      target="_blank"
      rel="noreferrer"
      className={buttonClasses("secondary", "sm") + " w-fit"}
    >
      {label}
    </a>
  );
}
