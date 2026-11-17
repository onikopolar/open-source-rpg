-- AlterTable
ALTER TABLE "tabletop_tokens" ADD COLUMN     "folder_id" TEXT;

-- CreateTable
CREATE TABLE "token_folders" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "parent_id" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "token_folders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "token_folders_parent_id_idx" ON "token_folders"("parent_id");

-- CreateIndex
CREATE INDEX "tabletop_tokens_folder_id_idx" ON "tabletop_tokens"("folder_id");

-- AddForeignKey
ALTER TABLE "token_folders" ADD CONSTRAINT "token_folders_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "token_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tabletop_tokens" ADD CONSTRAINT "tabletop_tokens_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "token_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
