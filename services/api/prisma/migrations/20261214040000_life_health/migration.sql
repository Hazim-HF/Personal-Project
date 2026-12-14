-- CreateTable
CREATE TABLE "life_health_profiles" (
    "userId" UUID NOT NULL,
    "targetWeight" DECIMAL(5,1),
    "heightCm" DECIMAL(4,1),
    "birthDate" DATE,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_health_profiles_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "life_weights" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "weight" DECIMAL(5,2) NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_weights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_fitness_tests" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "pushUps" INTEGER,
    "sitUps" INTEGER,
    "runSeconds" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_fitness_tests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "life_weights_userId_day_key" ON "life_weights"("userId", "day");

-- CreateIndex
CREATE INDEX "life_fitness_tests_userId_idx" ON "life_fitness_tests"("userId");

-- AddForeignKey
ALTER TABLE "life_health_profiles" ADD CONSTRAINT "life_health_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_weights" ADD CONSTRAINT "life_weights_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "life_fitness_tests" ADD CONSTRAINT "life_fitness_tests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

