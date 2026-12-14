-- AlterEnum
ALTER TYPE "ServiceCategory" ADD VALUE 'FILTER';
ALTER TYPE "ServiceCategory" ADD VALUE 'BELT';
ALTER TYPE "ServiceCategory" ADD VALUE 'AIRCOND';

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'EWALLET', 'TRANSFER', 'OTHER');

-- AlterTable
ALTER TABLE "service_records" ADD COLUMN "paymentMethod" "PaymentMethod";

-- CreateTable
CREATE TABLE "service_items" (
    "id" UUID NOT NULL,
    "serviceRecordId" UUID NOT NULL,
    "category" "ServiceCategory" NOT NULL,
    "name" TEXT NOT NULL,
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_items_serviceRecordId_idx" ON "service_items"("serviceRecordId");

-- AddForeignKey
ALTER TABLE "service_items" ADD CONSTRAINT "service_items_serviceRecordId_fkey" FOREIGN KEY ("serviceRecordId") REFERENCES "service_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing records were single jobs: carry each across as a one-item visit.
INSERT INTO "service_items" ("id", "serviceRecordId", "category", "name", "cost", "sortOrder", "createdAt")
SELECT gen_random_uuid(), "id", "category", "title", "cost", 0, "createdAt"
FROM "service_records";
