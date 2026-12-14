-- Drop the dead REQUESTED value from BookingStatus. Nothing ever wrote it
-- (bookings start at AWAITING_WORKER; verified zero rows before applying).
ALTER TYPE "BookingStatus" RENAME TO "BookingStatus_old";
CREATE TYPE "BookingStatus" AS ENUM ('AWAITING_WORKER', 'CONFIRMED', 'EN_ROUTE', 'IN_PROGRESS', 'AWAITING_CONFIRMATION', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'NO_SHOW', 'EXPIRED');
ALTER TABLE "bookings" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "bookings" ALTER COLUMN "status" TYPE "BookingStatus" USING "status"::text::"BookingStatus";
ALTER TABLE "bookings" ALTER COLUMN "status" SET DEFAULT 'AWAITING_WORKER';
DROP TYPE "BookingStatus_old";
