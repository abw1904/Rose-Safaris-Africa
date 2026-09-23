CREATE TABLE "RefundAllocation" (
  "id" TEXT NOT NULL,
  "refundId" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "providerTransactionReference" TEXT NOT NULL,
  "providerRefundId" TEXT,
  "providerStatus" TEXT,
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RefundAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RefundAllocation_refundId_paymentId_key" UNIQUE ("refundId", "paymentId"),
  CONSTRAINT "RefundAllocation_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "Refund"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RefundAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "RefundAllocation_paymentId_idx" ON "RefundAllocation"("paymentId");
CREATE INDEX "RefundAllocation_status_idx" ON "RefundAllocation"("status");
CREATE INDEX "RefundAllocation_providerTransactionReference_idx" ON "RefundAllocation"("providerTransactionReference");
