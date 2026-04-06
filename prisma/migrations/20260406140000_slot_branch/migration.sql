-- CreateEnum
CREATE TYPE "Branch" AS ENUM ('GANGWON', 'SEOUL', 'GYEONGBUK', 'GYEONGNAM', 'JEONNAM', 'JEONBUK', 'HQ');

-- AlterTable
ALTER TABLE "Slot" ADD COLUMN "branch" "Branch" NOT NULL DEFAULT 'HQ';

-- DropIndex
DROP INDEX IF EXISTS "Slot_startAt_endAt_key";

-- CreateIndex
CREATE UNIQUE INDEX "Slot_startAt_endAt_branch_key" ON "Slot"("startAt", "endAt", "branch");

-- CreateIndex
CREATE INDEX "Slot_branch_idx" ON "Slot"("branch");
