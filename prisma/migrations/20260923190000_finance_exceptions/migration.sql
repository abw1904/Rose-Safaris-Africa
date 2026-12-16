CREATE TABLE "FinanceException" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "severity" TEXT NOT NULL DEFAULT 'HIGH',
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "bookingId" TEXT,
  "paymentId" TEXT,
  "refundId" TEXT,
  "message" TEXT NOT NULL,
  "details" JSONB,
  "firstDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acknowledgedAt" TIMESTAMP(3),
  "acknowledgedByUserId" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "resolvedByUserId" TEXT,
  "resolutionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinanceException_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FinanceException_code_entityType_entityId_key" ON "FinanceException"("code", "entityType", "entityId");
CREATE INDEX "FinanceException_status_severity_lastDetectedAt_idx" ON "FinanceException"("status", "severity", "lastDetectedAt");
CREATE INDEX "FinanceException_bookingId_idx" ON "FinanceException"("bookingId");
CREATE INDEX "FinanceException_paymentId_idx" ON "FinanceException"("paymentId");
CREATE INDEX "FinanceException_refundId_idx" ON "FinanceException"("refundId");