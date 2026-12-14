import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { createLogger } from "@/lib/logger";
import { normalizePhone } from "@/features/auth/phone";
import { previousNepalMonth } from "./company-rules";
import type {
  CompanyCreateInput,
  CompanyInvoiceInput,
  CompanyMemberInput,
  CompanyUpdateInput,
} from "@/contracts/admin";

export type CompanyListRow = {
  id: string;
  name: string;
  billingMode: "CASH" | "MONTHLY";
  isActive: boolean;
  contactName: string;
  contactPhone: string;
  members: number;
  bookings: number;
};

export type CompanyDetail = {
  id: string;
  name: string;
  panVat: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  addressText: string;
  billingMode: "CASH" | "MONTHLY";
  paymentTermDays: number;
  isActive: boolean;
  members: { userId: string; name: string; phone: string; role: "OWNER" | "MEMBER" }[];
  bookings: {
    id: string;
    bookingNo: string;
    serviceName: string;
    customerName: string;
    status: string;
    completedAt: string | null;
    amountPaisa: number;
    invoiceNo: string | null;
  }[];
  invoices: {
    id: string;
    invoiceNo: string;
    periodStart: string;
    periodEnd: string;
    status: string;
    totalPaisa: number;
    dueAt: string | null;
    createdAt: string;
  }[];
  totals: { completedPaisa: number; invoicedPaisa: number };
};

export type Membership = {
  companyId: string;
  name: string;
  billingMode: "CASH" | "MONTHLY";
  role: "OWNER" | "MEMBER";
};

export async function listCompanies(): Promise<CompanyListRow[]> {
  const rows = await getPrisma().company.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      billingMode: true,
      isActive: true,
      contactName: true,
      contactPhone: true,
      _count: { select: { members: true, bookings: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    billingMode: row.billingMode,
    isActive: row.isActive,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    members: row._count.members,
    bookings: row._count.bookings,
  }));
}

/** Active companies the signed-in customer can book for. */
export async function listMemberships(userId: string): Promise<Membership[]> {
  const rows = await getPrisma().companyMember.findMany({
    where: { userId, company: { isActive: true } },
    orderBy: { company: { name: "asc" } },
    select: { role: true, company: { select: { id: true, name: true, billingMode: true } } },
  });
  return rows.map((row) => ({
    companyId: row.company.id,
    name: row.company.name,
    billingMode: row.company.billingMode,
    role: row.role,
  }));
}

export async function getCompany(id: string): Promise<CompanyDetail | null> {
  const prisma = getPrisma();
  const [row, bookings, invoices] = await Promise.all([
    prisma.company.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        panVat: true,
        contactName: true,
        contactPhone: true,
        contactEmail: true,
        addressText: true,
        billingMode: true,
        paymentTermDays: true,
        isActive: true,
        members: {
          orderBy: { createdAt: "asc" },
          select: {
            role: true,
            user: { select: { id: true, name: true, phone: true } },
          },
        },
      },
    }),
    prisma.booking.findMany({
      where: { companyId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        bookingNo: true,
        status: true,
        completedAt: true,
        estimatePaisa: true,
        discountPaisa: true,
        finalPaisa: true,
        service: { select: { name: true } },
        customer: { select: { name: true } },
        invoiceLines: { select: { invoice: { select: { invoiceNo: true } } } },
      },
    }),
    prisma.companyInvoice.findMany({
      where: { companyId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        invoiceNo: true,
        periodStart: true,
        periodEnd: true,
        status: true,
        totalPaisa: true,
        dueAt: true,
        createdAt: true,
      },
    }),
  ]);
  if (!row) return null;

  const completedPaisa = bookings
    .filter((booking) => booking.status === "COMPLETED")
    .reduce(
      (sum, booking) =>
        sum + (booking.finalPaisa ?? Math.max(0, booking.estimatePaisa - booking.discountPaisa)),
      0,
    );
  const invoicedPaisa = invoices
    .filter((invoice) => invoice.status !== "VOID")
    .reduce((sum, invoice) => sum + invoice.totalPaisa, 0);

  return {
    id: row.id,
    name: row.name,
    panVat: row.panVat,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    addressText: row.addressText,
    billingMode: row.billingMode,
    paymentTermDays: row.paymentTermDays,
    isActive: row.isActive,
    members: row.members.map((member) => ({
      userId: member.user.id,
      name: member.user.name,
      phone: member.user.phone,
      role: member.role,
    })),
    bookings: bookings.map((booking) => ({
      id: booking.id,
      bookingNo: booking.bookingNo,
      serviceName: booking.service.name,
      customerName: booking.customer.name,
      status: booking.status,
      completedAt: booking.completedAt?.toISOString() ?? null,
      amountPaisa:
        booking.finalPaisa ?? Math.max(0, booking.estimatePaisa - booking.discountPaisa),
      invoiceNo: booking.invoiceLines[0]?.invoice.invoiceNo ?? null,
    })),
    invoices: invoices.map((invoice) => ({
      id: invoice.id,
      invoiceNo: invoice.invoiceNo,
      periodStart: invoice.periodStart.toISOString(),
      periodEnd: invoice.periodEnd.toISOString(),
      status: invoice.status,
      totalPaisa: invoice.totalPaisa,
      dueAt: invoice.dueAt?.toISOString() ?? null,
      createdAt: invoice.createdAt.toISOString(),
    })),
    totals: { completedPaisa, invoicedPaisa },
  };
}

export async function createCompany(
  input: CompanyCreateInput,
  actorUserId: string,
): Promise<{ id: string }> {
  return getPrisma().$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: input.name,
        panVat: input.panVat || null,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail || null,
        addressText: input.addressText,
        billingMode: input.billingMode,
        paymentTermDays: input.paymentTermDays,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorUserId,
      action: "COMPANY_CREATE",
      entityType: "company",
      entityId: company.id,
      metadata: { name: input.name, billingMode: input.billingMode },
    });
    return company;
  });
}

export async function updateCompany(input: {
  companyId: string;
  actorUserId: string;
  payload: CompanyUpdateInput;
}): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    await tx.company.update({
      where: { id: input.companyId },
      data: {
        ...input.payload,
        panVat: input.payload.panVat === "" ? null : input.payload.panVat,
        contactEmail: input.payload.contactEmail === "" ? null : input.payload.contactEmail,
      },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "COMPANY_UPDATE",
      entityType: "company",
      entityId: input.companyId,
      metadata: { fields: Object.keys(input.payload) },
    });
  });
}

export async function addCompanyMember(input: {
  companyId: string;
  actorUserId: string;
  payload: CompanyMemberInput;
}): Promise<{ userId: string; name: string }> {
  const prisma = getPrisma();
  const phone = normalizePhone(input.payload.phone);
  if (!phone) throw new AppError("VALIDATION", "Enter a Nepali mobile number.", 422);

  const user = await prisma.user.findFirst({
    where: { phone, isActive: true },
    select: { id: true, name: true },
  });
  if (!user) {
    throw new AppError(
      "VALIDATION",
      "That phone has no account yet. Ask them to sign in once, then add them.",
      422,
      { phone: ["No account for that number."] },
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.companyMember.upsert({
      where: { companyId_userId: { companyId: input.companyId, userId: user.id } },
      update: { role: input.payload.role },
      create: {
        companyId: input.companyId,
        userId: user.id,
        role: input.payload.role,
      },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "COMPANY_MEMBER_ADD",
      entityType: "company",
      entityId: input.companyId,
      metadata: { userId: user.id, role: input.payload.role },
    });
  });

  return { userId: user.id, name: user.name };
}

export async function removeCompanyMember(input: {
  companyId: string;
  userId: string;
  actorUserId: string;
}): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    await tx.companyMember.deleteMany({
      where: { companyId: input.companyId, userId: input.userId },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "COMPANY_MEMBER_REMOVE",
      entityType: "company",
      entityId: input.companyId,
      metadata: { userId: input.userId },
    });
  });
}

/**
 * One invoice for every completed company booking in the period that has not
 * been billed yet. Commission stays in the ledger; this bill is the receivable.
 */
export async function generateCompanyInvoice(input: {
  companyId: string;
  /** Null when cron generates the invoice; the audit row then has no actor. */
  actorUserId: string | null;
  payload: CompanyInvoiceInput;
}): Promise<{ invoiceId: string; invoiceNo: string; totalPaisa: number }> {
  const prisma = getPrisma();
  const company = await prisma.company.findUnique({
    where: { id: input.companyId },
    select: { id: true, billingMode: true, paymentTermDays: true },
  });
  if (!company) throw new AppError("NOT_FOUND", "That company does not exist.", 404);
  if (company.billingMode !== "MONTHLY") {
    throw new AppError("CONFLICT", "Cash companies pay per job; there is nothing to invoice.", 409);
  }

  const periodStart = new Date(input.payload.periodStart);
  const periodEnd = new Date(input.payload.periodEnd);
  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime())) {
    throw new AppError("VALIDATION", "Choose a valid period.", 422);
  }
  if (periodEnd <= periodStart) {
    throw new AppError("VALIDATION", "The period end must be after the start.", 422);
  }

  // The count-then-create numbering races under concurrent generates; the
  // unique invoiceNo turns the loser into a retry with the next suffix.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const bookings = await tx.booking.findMany({
          where: {
            companyId: company.id,
            status: "COMPLETED",
            completedAt: { gte: periodStart, lt: periodEnd },
            invoiceLines: { none: {} },
          },
          orderBy: { completedAt: "asc" },
          select: {
            id: true,
            bookingNo: true,
            estimatePaisa: true,
            discountPaisa: true,
            finalPaisa: true,
            service: { select: { name: true } },
          },
        });
        if (bookings.length === 0) {
          throw new AppError("CONFLICT", "No unbilled completed jobs in that period.", 409);
        }

        const prefix = `CI-${periodEnd.toISOString().slice(0, 7).replace("-", "")}-`;
        const count = await tx.companyInvoice.count({
          where: { invoiceNo: { startsWith: prefix } },
        });
        const invoiceNo = `${prefix}${String(count + 1 + attempt).padStart(3, "0")}`;
        const totalPaisa = bookings.reduce(
          (sum, booking) =>
            sum + (booking.finalPaisa ?? Math.max(0, booking.estimatePaisa - booking.discountPaisa)),
          0,
        );

        const invoice = await tx.companyInvoice.create({
          data: {
            companyId: company.id,
            invoiceNo,
            periodStart,
            periodEnd,
            totalPaisa,
            note: input.payload.note ?? "",
            lines: {
              create: bookings.map((booking) => ({
                bookingId: booking.id,
                amountPaisa:
                  booking.finalPaisa ?? Math.max(0, booking.estimatePaisa - booking.discountPaisa),
                description: `${booking.bookingNo} · ${booking.service.name}`,
              })),
            },
          },
          select: { id: true },
        });

        await writeAudit(tx, {
          actorUserId: input.actorUserId,
          action: "COMPANY_INVOICE_CREATE",
          entityType: "company_invoice",
          entityId: invoice.id,
          metadata: { companyId: company.id, invoiceNo, totalPaisa, lines: bookings.length },
        });

        return { invoiceId: invoice.id, invoiceNo, totalPaisa };
      });
    } catch (error) {
      const target = (error as { meta?: { target?: string[] } }).meta?.target ?? [];
      if (
        (error as { code?: string }).code === "P2002" &&
        target.includes("invoiceNo") &&
        attempt < 4
      ) {
        continue;
      }
      throw error;
    }
  }
  throw new AppError("CONFLICT", "That invoice number is taken. Try again.", 409);
}

export async function setCompanyInvoiceStatus(input: {
  companyId: string;
  invoiceId: string;
  actorUserId: string;
  action: "send" | "pay" | "void";
  reason?: string | null;
}): Promise<void> {
  const prisma = getPrisma();
  const invoice = await prisma.companyInvoice.findFirst({
    where: { id: input.invoiceId, companyId: input.companyId },
    select: {
      id: true,
      invoiceNo: true,
      status: true,
      dueAt: true,
      company: { select: { paymentTermDays: true } },
      lines: { select: { bookingId: true, amountPaisa: true } },
    },
  });
  if (!invoice) throw new AppError("NOT_FOUND", "That invoice does not exist.", 404);
  if (invoice.status === "PAID") throw new AppError("CONFLICT", "That invoice is already paid.", 409);
  if (invoice.status === "VOID") throw new AppError("CONFLICT", "That invoice is void.", 409);

  // DRAFT -> SENT -> PAID; a sent invoice is only voided with a recorded reason.
  if (input.action === "send" && invoice.status !== "DRAFT") {
    throw new AppError("CONFLICT", "That invoice is already sent.", 409);
  }
  if (input.action === "pay" && invoice.status !== "SENT") {
    throw new AppError("CONFLICT", "Send the invoice before marking it paid.", 409);
  }
  if (input.action === "void" && invoice.status === "SENT" && (input.reason ?? "").trim().length < 5) {
    throw new AppError("VALIDATION", "Add a reason to void a sent invoice.", 422, {
      reason: ["Give a reason of at least 5 characters."],
    });
  }

  const data =
    input.action === "send"
      ? {
          status: "SENT" as const,
          sentAt: new Date(),
          dueAt:
            invoice.dueAt ??
            new Date(Date.now() + invoice.company.paymentTermDays * 86_400_000),
        }
      : input.action === "pay"
        ? { status: "PAID" as const, paidAt: new Date() }
        : { status: "VOID" as const };

  await prisma.$transaction(async (tx) => {
    if (input.action === "pay") {
      // One Payment row per booking line: the invoice is the receivable, the
      // rows keep per-job settlement traceable without a schema change.
      await tx.payment.createMany({
        data: invoice.lines.map((line) => ({
          bookingId: line.bookingId,
          method: "COMPANY_INVOICE",
          providerRef: `company-invoice:${invoice.invoiceNo}:${line.bookingId}`,
          amountPaisa: line.amountPaisa,
          status: "PAID",
          paidAt: new Date(),
          createdByUserId: input.actorUserId,
        })),
        skipDuplicates: true,
      });
    }
    await tx.companyInvoice.update({ where: { id: invoice.id }, data });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "COMPANY_INVOICE_STATUS",
      entityType: "company_invoice",
      entityId: invoice.id,
      reason: input.reason?.trim() ? input.reason.trim() : null,
      metadata: { action: input.action, from: invoice.status, invoiceNo: invoice.invoiceNo },
    });
  });
}

export type CompanyInvoiceDetail = {
  id: string;
  invoiceNo: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  totalPaisa: number;
  dueAt: string | null;
  sentAt: string | null;
  paidAt: string | null;
  note: string;
  createdAt: string;
  company: {
    id: string;
    name: string;
    panVat: string | null;
    addressText: string;
    contactName: string;
    contactPhone: string;
    contactEmail: string | null;
  };
  lines: { id: string; description: string; amountPaisa: number }[];
};

export async function getCompanyInvoice(
  companyId: string,
  invoiceId: string,
): Promise<CompanyInvoiceDetail | null> {
  const row = await getPrisma().companyInvoice.findFirst({
    where: { id: invoiceId, companyId },
    select: {
      id: true,
      invoiceNo: true,
      status: true,
      periodStart: true,
      periodEnd: true,
      totalPaisa: true,
      dueAt: true,
      sentAt: true,
      paidAt: true,
      note: true,
      createdAt: true,
      company: {
        select: {
          id: true,
          name: true,
          panVat: true,
          addressText: true,
          contactName: true,
          contactPhone: true,
          contactEmail: true,
        },
      },
      lines: {
        orderBy: { description: "asc" },
        select: { id: true, description: true, amountPaisa: true },
      },
    },
  });
  if (!row) return null;
  return {
    ...row,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd.toISOString(),
    dueAt: row.dueAt?.toISOString() ?? null,
    sentAt: row.sentAt?.toISOString() ?? null,
    paidAt: row.paidAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

const logger = createLogger();

/**
 * Cron: one DRAFT invoice per monthly company for last Nepal month. The office
 * reviews and marks it sent; billing a company is never automatic.
 */
export async function generateDueMonthlyInvoices(
  now = new Date(),
): Promise<{ generated: number; companies: number }> {
  const { start, end } = previousNepalMonth(now);
  const companies = await getPrisma().company.findMany({
    where: { billingMode: "MONTHLY" },
    select: { id: true },
  });

  let generated = 0;
  for (const company of companies) {
    try {
      await generateCompanyInvoice({
        companyId: company.id,
        actorUserId: null,
        payload: {
          periodStart: start.toISOString(),
          periodEnd: end.toISOString(),
          note: "Monthly account",
        },
      });
      generated += 1;
    } catch (error) {
      if (error instanceof AppError && error.code === "CONFLICT") continue;
      logger.warn("company.invoice_cron_failed", { companyId: company.id, error });
    }
  }
  return { generated, companies: companies.length };
}
