-- CreateTable
CREATE TABLE "life_targets" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "why" TEXT NOT NULL DEFAULT '',
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_habits" (
    "id" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_habits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_checkins" (
    "id" UUID NOT NULL,
    "habitId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "life_checkins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_week_notes" (
    "id" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "weekStart" DATE NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_week_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_doas" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DOA',
    "title" TEXT NOT NULL,
    "arabic" TEXT NOT NULL DEFAULT '',
    "rumi" TEXT NOT NULL DEFAULT '',
    "meaning" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "favourite" BOOLEAN NOT NULL DEFAULT false,
    "answeredAt" DATE,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_doas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_wishes" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "why" TEXT NOT NULL DEFAULT '',
    "price" DECIMAL(12,2),
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'WANTED',
    "url" TEXT NOT NULL DEFAULT '',
    "boughtAt" DATE,
    "paid" DECIMAL(12,2),
    "review" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_wishes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_bucket_items" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "doneAt" DATE,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_bucket_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_notes" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "tag" TEXT NOT NULL DEFAULT '',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "life_targets_userId_idx" ON "life_targets"("userId");

-- CreateIndex
CREATE INDEX "life_habits_targetId_idx" ON "life_habits"("targetId");

-- CreateIndex
CREATE UNIQUE INDEX "life_checkins_habitId_day_key" ON "life_checkins"("habitId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "life_week_notes_targetId_weekStart_key" ON "life_week_notes"("targetId", "weekStart");

-- CreateIndex
CREATE INDEX "life_doas_userId_idx" ON "life_doas"("userId");

-- CreateIndex
CREATE INDEX "life_wishes_userId_idx" ON "life_wishes"("userId");

-- CreateIndex
CREATE INDEX "life_bucket_items_userId_idx" ON "life_bucket_items"("userId");

-- CreateIndex
CREATE INDEX "life_notes_userId_idx" ON "life_notes"("userId");

-- AddForeignKey
ALTER TABLE "life_targets" ADD CONSTRAINT "life_targets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_habits" ADD CONSTRAINT "life_habits_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "life_targets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_checkins" ADD CONSTRAINT "life_checkins_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "life_habits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_week_notes" ADD CONSTRAINT "life_week_notes_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "life_targets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_doas" ADD CONSTRAINT "life_doas_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_wishes" ADD CONSTRAINT "life_wishes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_bucket_items" ADD CONSTRAINT "life_bucket_items_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_notes" ADD CONSTRAINT "life_notes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

