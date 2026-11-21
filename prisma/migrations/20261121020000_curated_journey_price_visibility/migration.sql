ALTER TABLE "CuratedJourney"
ADD COLUMN "showPrice" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "JourneyEnquiry"
ADD COLUMN "packagePriceShown" BOOLEAN;
