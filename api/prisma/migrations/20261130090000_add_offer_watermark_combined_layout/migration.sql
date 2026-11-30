-- Marca d'água: terceiro tipo `COMBINED` (logo + nome num bloco) e o estilo do bloco em `layout`.
-- Só aditiva: registros existentes ganham `layout = TAG` (sem efeito fora do COMBINED).
-- AlterEnum
ALTER TYPE "OfferWatermarkKind" ADD VALUE 'COMBINED';

-- CreateEnum
CREATE TYPE "OfferWatermarkLayout" AS ENUM ('CREST', 'TAG', 'PILL');

-- AlterTable
ALTER TABLE "offer_watermarks" ADD COLUMN "layout" "OfferWatermarkLayout" NOT NULL DEFAULT 'TAG';
