-- Record immutable commercial acceptance metadata for customer-accepted quotes
ALTER TABLE "Quote"
  ADD COLUMN "acceptedAt" TIMESTAMP(3),
  ADD COLUMN "acceptedByUserId" TEXT,
  ADD COLUMN "acceptedTermsVersion" TEXT,
  ADD COLUMN "acceptedCancellationPolicyVersion" TEXT,
  ADD COLUMN "acceptanceSource" TEXT;
