-- CreateTable
CREATE TABLE "taaruf_questions" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "timing" TEXT NOT NULL,
    "notRecommended" BOOLEAN NOT NULL DEFAULT false,
    "selfStatus" TEXT,
    "selfAnswer" TEXT NOT NULL DEFAULT '',
    "selfPlan" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "taaruf_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taaruf_candidates" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "checklist" JSONB NOT NULL DEFAULT '{}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "taaruf_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taaruf_answers" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "answer" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "askedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "taaruf_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taaruf_notes" (
    "id" UUID NOT NULL,
    "weddingId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "source" TEXT,
    "noteDate" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "taaruf_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "taaruf_questions_weddingId_idx" ON "taaruf_questions"("weddingId");

-- CreateIndex
CREATE INDEX "taaruf_candidates_weddingId_idx" ON "taaruf_candidates"("weddingId");

-- CreateIndex
CREATE INDEX "taaruf_answers_candidateId_idx" ON "taaruf_answers"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "taaruf_answers_questionId_candidateId_key" ON "taaruf_answers"("questionId", "candidateId");

-- CreateIndex
CREATE INDEX "taaruf_notes_weddingId_idx" ON "taaruf_notes"("weddingId");

-- AddForeignKey
ALTER TABLE "taaruf_questions" ADD CONSTRAINT "taaruf_questions_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taaruf_candidates" ADD CONSTRAINT "taaruf_candidates_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taaruf_answers" ADD CONSTRAINT "taaruf_answers_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "taaruf_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taaruf_answers" ADD CONSTRAINT "taaruf_answers_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "taaruf_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taaruf_notes" ADD CONSTRAINT "taaruf_notes_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
