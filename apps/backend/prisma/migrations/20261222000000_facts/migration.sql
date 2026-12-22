-- "Did you know?" and "Myth Buster" cards.

-- CreateEnum
CREATE TYPE "FactKind" AS ENUM ('DID_YOU_KNOW', 'MYTH_BUSTER');

-- CreateEnum
CREATE TYPE "FactVerdict" AS ENUM ('FALSE', 'NEEDS_CONTEXT', 'TRUE', 'FOOD_SAFETY', 'INSUFFICIENT_EVIDENCE', 'CULTURAL_PRACTICE');

-- CreateTable
CREATE TABLE "Fact" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" "FactKind" NOT NULL,
    "verdict" "FactVerdict",
    "context" TEXT,
    "topic" TEXT,
    "audience" TEXT,
    "refCode" TEXT,
    "origin" TEXT NOT NULL DEFAULT 'STAFF',
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewNote" TEXT,
    "createdById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FactTranslation" (
    "id" TEXT NOT NULL,
    "factId" TEXT NOT NULL,
    "languageCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "detail" TEXT,
    "status" "TranslationStatus" NOT NULL DEFAULT 'DRAFT',
    "machineTranslated" BOOLEAN NOT NULL DEFAULT false,
    "translatedById" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FactTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FactSource" (
    "factId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "section" TEXT,

    CONSTRAINT "FactSource_pkey" PRIMARY KEY ("factId","sourceId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Fact_slug_key" ON "Fact"("slug");

-- CreateIndex
CREATE INDEX "Fact_status_kind_idx" ON "Fact"("status", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "FactTranslation_factId_languageCode_key" ON "FactTranslation"("factId", "languageCode");

-- AddForeignKey
ALTER TABLE "FactTranslation" ADD CONSTRAINT "FactTranslation_factId_fkey" FOREIGN KEY ("factId") REFERENCES "Fact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FactSource" ADD CONSTRAINT "FactSource_factId_fkey" FOREIGN KEY ("factId") REFERENCES "Fact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FactSource" ADD CONSTRAINT "FactSource_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE CASCADE ON UPDATE CASCADE;
