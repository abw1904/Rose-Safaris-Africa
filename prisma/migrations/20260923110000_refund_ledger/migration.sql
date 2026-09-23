CREATE TYPE "RefundStatus" AS ENUM ('PROCESSED', 'VOIDED');

CREATE TABLE "Refund" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "cancellationRequestId" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "provider" "PaymentProvider" NOT NULL DEFAULT 'MANUAL',
  "reference" TEXT NOT NULL,
  "status" "RefundStatus" NOT NULL DEFAULT 'PROCESSED',
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Refund_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Refund_cancellationRequestId_key" UNIQUE ("cancellationRequestId"),
  CONSTRAINT "Refund_reference_key" UNIQUE ("reference"),
  CONSTRAINT "Refund_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Refund_cancellationRequestId_fkey" FOREIGN KEY ("cancellationRequestId") REFERENCES "CancellationRequest"("id") ON UPDATE CASCADE
);
CREATE INDEX "Refund_bookingId_idx" ON "Refund"("bookingId");
CREATE INDEX "Refund_status_idx" ON "Refund"("status");