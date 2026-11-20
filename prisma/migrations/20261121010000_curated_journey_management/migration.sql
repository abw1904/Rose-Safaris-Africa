CREATE TABLE "CuratedJourney" (
  "id" TEXT NOT NULL,
  "packageCode" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "priceMinor" INTEGER NOT NULL,
  "category" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "route" TEXT NOT NULL,
  "inclusions" TEXT[] NOT NULL,
  "exclusions" TEXT[] NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CuratedJourney_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CuratedJourney_packageCode_key" ON "CuratedJourney"("packageCode");
CREATE INDEX "CuratedJourney_active_createdAt_idx" ON "CuratedJourney"("active", "createdAt");
INSERT INTO "CuratedJourney" ("id","packageCode","title","priceMinor","category","summary","route","inclusions","exclusions","active","createdAt","updatedAt") VALUES
('cj-classic','CLASSIC_3000','Classic Kenya Safari',300000,'01 · OVERLAND','Seven days across Kenya''s defining landscapes, primarily overland.','Maasai Mara → Lake Nakuru → Lake Naivasha → Amboseli',
ARRAY['Accommodation for the 7-day, 6-night itinerary','Meals throughout the itinerary','Road transport between destinations and scheduled transfers','Guided game drives and safari activities in the itinerary','Applicable national park and conservancy fees','Local trip coordination by Rose Safaris Africa'],
ARRAY['International flights to and from Kenya','Kenya visa or other entry requirements','Travel insurance','Gratuities and personal purchases','Optional activities not listed in the itinerary'],true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('cj-sky','SKY_5500','Rose Sky Safari',500000,'02 · AVIATION-LED','A seven-day premium journey combining safari by road with carefully chosen bush aviation.','Maasai Mara → Amboseli → Lake Nakuru',
ARRAY['Accommodation for the 7-day, 6-night itinerary','Meals throughout the itinerary','Bush flight from the Maasai Mara to Amboseli','Charter flight from Amboseli to Lake Nakuru','Charter flight from Lake Nakuru to Nairobi','Ground transfers and scheduled safari transport','Guided game drives and safari activities in the itinerary','Applicable national park and conservancy fees','Local trip coordination by Rose Safaris Africa'],
ARRAY['International flights to and from Kenya','Kenya visa or other entry requirements','Travel insurance','Gratuities and personal purchases','Optional activities not listed in the itinerary'],true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
