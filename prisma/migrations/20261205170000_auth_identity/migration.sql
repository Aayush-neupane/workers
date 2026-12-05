-- Identity hardening: Google accounts are keyed by Google's subject, and an
-- email is only trusted once Google has verified it.
ALTER TABLE "users" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN "googleSub" TEXT;

CREATE UNIQUE INDEX "users_googleSub_key" ON "users"("googleSub");
