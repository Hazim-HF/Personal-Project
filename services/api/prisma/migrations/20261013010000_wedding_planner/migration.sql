-- CreateEnum
CREATE TYPE "WeddingSide" AS ENUM ('BRIDE', 'GROOM', 'BOTH');

-- CreateEnum
CREATE TYPE "RsvpStatus" AS ENUM ('PENDING', 'ATTENDING', 'DECLINED');

-- CreateEnum
CREATE TYPE "CardStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateTable
CREATE TABLE "weddings" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "brideName" TEXT NOT NULL,
    "groomName" TEXT NOT NULL,
    "weddingDate" TIMESTAMP(3),
    "budget" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wedding_tasks" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "templateKey" TEXT,
    "title" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "dueOffsetDays" INTEGER,
    "dueDate" TIMESTAMP(3),
    "assignee" "WeddingSide",
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "cost" DECIMAL(12,2),
    "paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wedding_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wedding_guests" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "side" "WeddingSide" NOT NULL DEFAULT 'BOTH',
    "group" TEXT,
    "pax" INTEGER NOT NULL DEFAULT 1,
    "rsvpStatus" "RsvpStatus" NOT NULL DEFAULT 'PENDING',
    "rsvpPax" INTEGER,
    "rsvpNote" TEXT,
    "rsvpAt" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "inviteToken" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wedding_guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wedding_cards" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "CardStatus" NOT NULL DEFAULT 'DRAFT',
    "theme" TEXT NOT NULL DEFAULT 'lavender',
    "content" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wedding_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wedding_wishes" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "guestName" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wedding_wishes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wedding_gifts" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "link" TEXT,
    "note" TEXT,
    "claimedBy" TEXT,
    "claimedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wedding_gifts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "weddings_userId_key" ON "weddings"("userId");

-- CreateIndex
CREATE INDEX "wedding_tasks_weddingId_idx" ON "wedding_tasks"("weddingId");

-- CreateIndex
CREATE UNIQUE INDEX "wedding_guests_inviteToken_key" ON "wedding_guests"("inviteToken");

-- CreateIndex
CREATE INDEX "wedding_guests_weddingId_idx" ON "wedding_guests"("weddingId");

-- CreateIndex
CREATE UNIQUE INDEX "wedding_cards_weddingId_key" ON "wedding_cards"("weddingId");

-- CreateIndex
CREATE UNIQUE INDEX "wedding_cards_slug_key" ON "wedding_cards"("slug");

-- CreateIndex
CREATE INDEX "wedding_wishes_weddingId_createdAt_idx" ON "wedding_wishes"("weddingId", "createdAt");

-- CreateIndex
CREATE INDEX "wedding_gifts_weddingId_idx" ON "wedding_gifts"("weddingId");

-- AddForeignKey
ALTER TABLE "weddings" ADD CONSTRAINT "weddings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wedding_tasks" ADD CONSTRAINT "wedding_tasks_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wedding_guests" ADD CONSTRAINT "wedding_guests_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wedding_cards" ADD CONSTRAINT "wedding_cards_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wedding_wishes" ADD CONSTRAINT "wedding_wishes_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wedding_gifts" ADD CONSTRAINT "wedding_gifts_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

