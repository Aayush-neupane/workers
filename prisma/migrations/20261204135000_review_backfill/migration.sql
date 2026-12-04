-- Reviews written before moderation existed were already public.
UPDATE "reviews" SET "status" = 'APPROVED', "reviewedAt" = NOW() WHERE "status" = 'PENDING';
