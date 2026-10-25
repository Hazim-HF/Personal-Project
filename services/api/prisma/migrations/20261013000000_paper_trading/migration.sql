-- CreateEnum
CREATE TYPE "PaperTradeSide" AS ENUM ('BUY', 'SELL');

-- CreateTable
CREATE TABLE "paper_accounts" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "currency" TEXT NOT NULL,
    "startingCash" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paper_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_trades" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "paperAccountId" UUID NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT,
    "side" "PaperTradeSide" NOT NULL,
    "quantity" DECIMAL(18,6) NOT NULL,
    "price" DECIMAL(14,4) NOT NULL,
    "fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "tradedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_trades_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "paper_accounts_userId_currency_key" ON "paper_accounts"("userId", "currency");

-- CreateIndex
CREATE INDEX "paper_trades_paperAccountId_tradedAt_idx" ON "paper_trades"("paperAccountId", "tradedAt");

-- CreateIndex
CREATE INDEX "paper_trades_userId_idx" ON "paper_trades"("userId");

-- AddForeignKey
ALTER TABLE "paper_accounts" ADD CONSTRAINT "paper_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_trades" ADD CONSTRAINT "paper_trades_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_trades" ADD CONSTRAINT "paper_trades_paperAccountId_fkey" FOREIGN KEY ("paperAccountId") REFERENCES "paper_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

