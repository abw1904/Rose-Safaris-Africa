-- Align refund database defaults with the provider lifecycle
ALTER TABLE "Refund"
  ALTER COLUMN "status" SET DEFAULT 'PROCESSED',
  ALTER COLUMN "processedAt" DROP DEFAULT;
