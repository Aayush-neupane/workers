-- Weekly repeat series. New table + nullable link; no existing data touched.
CREATE TYPE "SeriesStatus" AS ENUM ('ACTIVE', 'CANCELLED');

ALTER TABLE "bookings" ADD COLUMN "seriesId" TEXT;

CREATE TABLE "booking_series" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "addressId" TEXT,
    "weekday" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "status" "SeriesStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "booking_series_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "booking_series_customerId_status_idx" ON "booking_series"("customerId", "status");

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "booking_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "booking_series" ADD CONSTRAINT "booking_series_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "booking_series" ADD CONSTRAINT "booking_series_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "booking_series" ADD CONSTRAINT "booking_series_addressId_fkey" FOREIGN KEY ("addressId") REFERENCES "addresses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
