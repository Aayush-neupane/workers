-- Preferred pro: the customer can ask for a saved pro first.
-- Nullable with SET NULL so deleting a pro profile never blocks bookings.
ALTER TABLE "bookings" ADD COLUMN "requestedWorkerId" TEXT;

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_requestedWorkerId_fkey"
  FOREIGN KEY ("requestedWorkerId") REFERENCES "worker_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
