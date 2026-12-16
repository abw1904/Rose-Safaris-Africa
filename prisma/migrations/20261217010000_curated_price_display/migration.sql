-- Preserve existing public pricing behaviour while introducing starting-price and quotation-only modes.
CREATE TYPE "CuratedPriceDisplay" AS ENUM ('FROM', 'FIXED', 'QUOTE');
ALTER TABLE "CuratedJourney" ADD COLUMN "priceDisplay" "CuratedPriceDisplay" NOT NULL DEFAULT 'FIXED';
UPDATE "CuratedJourney" SET "priceDisplay" = CASE WHEN "showPrice" THEN 'FIXED'::"CuratedPriceDisplay" ELSE 'QUOTE'::"CuratedPriceDisplay" END;
ALTER TABLE "CuratedJourney" DROP COLUMN "showPrice";
ALTER TABLE "JourneyEnquiry" ADD COLUMN "packagePriceDisplay" TEXT;
