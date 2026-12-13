-- CreateTable
CREATE TABLE "wedding_notes" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "link" TEXT,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wedding_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wedding_notes_weddingId_idx" ON "wedding_notes"("weddingId");

-- AddForeignKey
ALTER TABLE "wedding_notes" ADD CONSTRAINT "wedding_notes_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

