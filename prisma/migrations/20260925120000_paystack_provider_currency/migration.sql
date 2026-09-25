ALTER TABLE "Payment"
ADD COLUMN "providerAmountMinor" INTEGER,
ADD COLUMN "providerCurrency" TEXT,
ADD COLUMN "fxRateBps" INTEGER;
