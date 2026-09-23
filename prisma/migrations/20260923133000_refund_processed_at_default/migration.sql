-- Align refund database defaults with the provider lifecycle
ALTER TABLE "Refund"
  ALTER COLUMN "status" SET DEFAULT 'PROCESSED',
  ALTER COLUMN "processedAt" DROP DEFAULT;


-- Support atomic notification worker claims and stale-claim recovery.
ALTER TABLE "Notification" ADD COLUMN "claimedAt" TIMESTAMP(3);
CREATE INDEX "Notification_status_claimedAt_idx" ON "Notification"("status", "claimedAt");
