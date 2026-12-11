import "server-only";
import { getPrisma } from "@/lib/db";
import { normalizePhone } from "@/features/auth/phone";
import type { InboundWhatsApp } from "@/lib/whatsapp-rules";

/**
 * A WhatsApp reply lands in the customer's open support thread, or starts one.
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
    where: { customerId: user.id, status: "OPEN" },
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
      subject: "WhatsApp message",
      messages: { create: { authorUserId: user.id, body: message.text } },
    },
  });
  return true;
}
