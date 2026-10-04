CREATE TABLE "CuratedDeparture" (
  "id" TEXT NOT NULL,
  "packageCode" TEXT NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CuratedDeparture_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CuratedDeparture_packageCode_startDate_key" ON "CuratedDeparture"("packageCode", "startDate");
CREATE INDEX "CuratedDeparture_packageCode_active_startDate_idx" ON "CuratedDeparture"("packageCode", "active", "startDate");