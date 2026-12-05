-- Admin console overhaul: category invites, per-document review, completion codes.
-- Old link invites cannot be converted to short codes, so clear them.
DELETE FROM "worker_invites";

CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

ALTER TYPE "BookingEventType" ADD VALUE 'CODE_REQUESTED';

DROP INDEX "worker_invites_tokenHash_key";

ALTER TABLE "bookings"
  ADD COLUMN "codeRequestedAt" TIMESTAMP(3),
  ADD COLUMN "codeRevealedAt" TIMESTAMP(3),
  ADD COLUMN "completionCodeEnc" TEXT;

ALTER TABLE "worker_documents"
  ADD COLUMN "note" TEXT,
  ADD COLUMN "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "uploadedByUserId" TEXT,
  ADD COLUMN "verifiedAt" TIMESTAMP(3),
  ADD COLUMN "verifiedByUserId" TEXT;

ALTER TABLE "worker_invites"
  DROP COLUMN "serviceId",
  DROP COLUMN "tokenHash",
  ADD COLUMN "categoryId" TEXT NOT NULL,
  ADD COLUMN "codeHash" TEXT NOT NULL;

ALTER TABLE "worker_profiles" ADD COLUMN "verifiedByUserId" TEXT;

CREATE UNIQUE INDEX "worker_invites_codeHash_key" ON "worker_invites"("codeHash");

ALTER TABLE "worker_invites" ADD CONSTRAINT "worker_invites_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
