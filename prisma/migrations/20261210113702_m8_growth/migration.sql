-- CreateEnum
CREATE TYPE "BookingUrgency" AS ENUM ('STANDARD', 'SAME_DAY');

-- CreateEnum
CREATE TYPE "BookingPartStatus" AS ENUM ('REQUESTED', 'APPROVED', 'DECLINED');

-- CreateEnum
CREATE TYPE "CompanyBillingMode" AS ENUM ('CASH', 'MONTHLY');

-- CreateEnum
CREATE TYPE "CompanyMemberRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "CompanyInvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PAID', 'VOID');

-- AlterTable
ALTER TABLE "booking_series" ADD COLUMN     "intervalWeeks" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "companyId" TEXT,
ADD COLUMN     "surchargePaisa" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "urgency" "BookingUrgency" NOT NULL DEFAULT 'STANDARD';

-- CreateTable
CREATE TABLE "companies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "panVat" TEXT,
    "contactName" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "contactEmail" TEXT,
    "addressText" TEXT NOT NULL DEFAULT '',
    "billingMode" "CompanyBillingMode" NOT NULL DEFAULT 'CASH',
    "paymentTermDays" INTEGER NOT NULL DEFAULT 7,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_members" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CompanyMemberRole" NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_invoices" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" "CompanyInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "totalPaisa" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_invoice_lines" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "company_invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_parts" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "status" "BookingPartStatus" NOT NULL DEFAULT 'REQUESTED',
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_daily" (
    "id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serviceId" TEXT,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "analytics_daily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "companies_isActive_name_idx" ON "companies"("isActive", "name");

-- CreateIndex
CREATE INDEX "company_members_userId_idx" ON "company_members"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "company_members_companyId_userId_key" ON "company_members"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "company_invoices_invoiceNo_key" ON "company_invoices"("invoiceNo");

-- CreateIndex
CREATE INDEX "company_invoices_companyId_createdAt_idx" ON "company_invoices"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "company_invoices_status_dueAt_idx" ON "company_invoices"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "company_invoice_lines_bookingId_key" ON "company_invoice_lines"("bookingId");

-- CreateIndex
CREATE INDEX "company_invoice_lines_invoiceId_idx" ON "company_invoice_lines"("invoiceId");

-- CreateIndex
CREATE INDEX "booking_parts_bookingId_createdAt_idx" ON "booking_parts"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "booking_parts_status_idx" ON "booking_parts"("status");

-- CreateIndex
CREATE INDEX "analytics_daily_name_day_idx" ON "analytics_daily"("name", "day");

-- CreateIndex
CREATE UNIQUE INDEX "analytics_daily_day_name_serviceId_key" ON "analytics_daily"("day", "name", "serviceId");

-- CreateIndex
CREATE INDEX "bookings_companyId_createdAt_idx" ON "bookings"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_invoices" ADD CONSTRAINT "company_invoices_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_invoice_lines" ADD CONSTRAINT "company_invoice_lines_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "company_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_invoice_lines" ADD CONSTRAINT "company_invoice_lines_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_parts" ADD CONSTRAINT "booking_parts_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_parts" ADD CONSTRAINT "booking_parts_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
