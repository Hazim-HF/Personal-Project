-- CreateEnum
CREATE TYPE "StatementFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN "statementFrequency" "StatementFrequency" DEFAULT 'MONTHLY';

-- Cash has no bank statement.
UPDATE "accounts" SET "statementFrequency" = NULL WHERE "type" = 'CASH';

-- CreateTable
CREATE TABLE "bank_statements" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "period" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_statements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bank_statements_accountId_period_key" ON "bank_statements"("accountId", "period");

-- CreateIndex
CREATE INDEX "bank_statements_userId_idx" ON "bank_statements"("userId");

-- AddForeignKey
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
