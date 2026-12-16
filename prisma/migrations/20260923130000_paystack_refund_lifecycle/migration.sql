-- Add Paystack refund lifecycle and provider references
ALTER TYPE "RefundStatus" RENAME TO "RefundStatus_old";
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'NEEDS_ATTENTION', 'FAILED', 'PROCESSED', 'VOIDED');
ALTER TABLE "Refund"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "RefundStatus" USING ("status"::text::"RefundStatus");
DROP TYPE "RefundStatus_old";
ALTER TABLE "Refund"
  ADD COLUMN "providerTransactionReference" TEXT,
  ADD COLUMN "providerRefundId" TEXT,
  ADD COLUMN "providerStatus" TEXT;
CREATE INDEX "Refund_providerTransactionReference_idx" ON "Refund"("providerTransactionReference");
CREATE INDEX "Refund_provider_status_idx" ON "Refund"("provider", "status");
