CREATE TYPE "CancellationRequestStatus" AS ENUM ('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'DECLINED', 'REFUNDED');

CREATE TABLE "CancellationRequest" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "status" "CancellationRequestStatus" NOT NULL DEFAULT 'REQUESTED',
  "reason" TEXT,
  "policyVersion" TEXT NOT NULL,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByUserId" TEXT,
  "approvedRefundMinor" INTEGER,
  "assessedChargeMinor" INTEGER,
  "reviewNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CancellationRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CancellationRequest_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CancellationRequest_bookingId_status_idx" ON "CancellationRequest"("bookingId", "status");
CREATE INDEX "CancellationRequest_status_requestedAt_idx" ON "CancellationRequest"("status", "requestedAt");