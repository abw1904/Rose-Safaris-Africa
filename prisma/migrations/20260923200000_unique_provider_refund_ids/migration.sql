-- Provider refund identifiers are authoritative external IDs and must never
-- be associated with more than one internal refund or allocation.
CREATE UNIQUE INDEX "Refund_providerRefundId_key"
ON "Refund"("providerRefundId");

CREATE UNIQUE INDEX "RefundAllocation_providerRefundId_key"
ON "RefundAllocation"("providerRefundId");
