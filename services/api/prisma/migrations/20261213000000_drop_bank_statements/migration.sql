-- DropForeignKey
ALTER TABLE "bank_statements" DROP CONSTRAINT "bank_statements_accountId_fkey";

-- DropForeignKey
ALTER TABLE "bank_statements" DROP CONSTRAINT "bank_statements_userId_fkey";

-- AlterTable
ALTER TABLE "accounts" DROP COLUMN "statementFrequency";

-- DropTable
DROP TABLE "bank_statements";

-- DropEnum
DROP TYPE "StatementFrequency";
