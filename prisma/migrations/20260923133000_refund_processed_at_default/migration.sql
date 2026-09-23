-- Align refund timestamp defaults with provider lifecycle
ALTER TABLE "Refund"
  ALTER COLUMN "processedAt" DROP DEFAULT;
