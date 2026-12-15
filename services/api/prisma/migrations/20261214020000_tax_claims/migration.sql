-- CreateTable
CREATE TABLE "tax_claims" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "transactionId" UUID,
    "year" INTEGER NOT NULL,
    "relief" TEXT NOT NULL,
    "part" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "receipt" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tax_claims_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tax_claims_userId_year_idx" ON "tax_claims"("userId", "year");

-- CreateIndex
CREATE INDEX "tax_claims_transactionId_idx" ON "tax_claims"("transactionId");

-- AddForeignKey
ALTER TABLE "tax_claims" ADD CONSTRAINT "tax_claims_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_claims" ADD CONSTRAINT "tax_claims_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
