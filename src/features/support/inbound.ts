import "server-only";
import { getPrisma } from "@/lib/db";
import { normalizePhone } from "@/features/auth/phone";
import type { InboundWhatsApp } from "@/lib/whatsapp-rules";

/**
 * A WhatsApp reply lands in the customer's dedicated WhatsApp thread
 * (subject "[WhatsApp]"), created on first message. We never guess the
 * customer's newest unrelated ticket.
 * BLOCKED (schema): dedupe by Meta message id needs
 * SupportMessage.externalId @unique — check-then-insert in a tx with a
 * unique-violation catch once that column exists.
 * Unknown numbers are ignored: the sender must be a signed-up customer.
 */
export async function recordInboundWhatsApp(message: InboundWhatsApp): Promise<boolean> {
  const phone = normalizePhone(message.from);
  if (!phone) return false;

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { phone },
    select: { id: true, isActive: true },
  });
  if (!user || !user.isActive) return false;

  const open = await prisma.supportTicket.findFirst({
    where: { customerId: user.id, status: "OPEN", subject: "[WhatsApp]" },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });

  if (open) {
    await prisma.$transaction([
      prisma.supportMessage.create({
        data: { ticketId: open.id, authorUserId: user.id, body: message.text },
      }),
      prisma.supportTicket.update({
        where: { id: open.id },
        data: { updatedAt: new Date() },
      }),
    ]);
    return true;
  }

  await prisma.supportTicket.create({
    data: {
      customerId: user.id,
      subject: "[WhatsApp]",
      messages: { create: { authorUserId: user.id, body: message.text } },
    },
  });
  return true;
}
