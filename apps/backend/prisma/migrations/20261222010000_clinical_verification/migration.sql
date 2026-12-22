-- Health worker (clinical) access requests.

-- CreateEnum
CREATE TYPE "ClinicalStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'REVOKED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "ClinicalVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "registeredName" TEXT NOT NULL,
    "profession" TEXT NOT NULL,
    "regulator" TEXT NOT NULL,
    "registrationNumber" TEXT NOT NULL,
    "facility" TEXT NOT NULL,
    "district" TEXT,
    "licenceExpiresOn" TIMESTAMP(3),
    "status" "ClinicalStatus" NOT NULL DEFAULT 'PENDING',
    "method" TEXT,
    "validUntil" TIMESTAMP(3),
    "decisionNote" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "consentAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicalVerification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicalVerification_userId_status_idx" ON "ClinicalVerification"("userId", "status");

-- CreateIndex
CREATE INDEX "ClinicalVerification_status_createdAt_idx" ON "ClinicalVerification"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "ClinicalVerification" ADD CONSTRAINT "ClinicalVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
