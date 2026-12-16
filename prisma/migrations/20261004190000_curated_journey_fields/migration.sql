ALTER TABLE "JourneyEnquiry"
ADD COLUMN "journeyType" TEXT NOT NULL DEFAULT 'CUSTOM',
ADD COLUMN "packageCode" TEXT,
ADD COLUMN "packageName" TEXT,
ADD COLUMN "packagePriceMinor" INTEGER;