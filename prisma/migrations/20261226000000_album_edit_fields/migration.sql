-- 앨범 어드민 수정본 컬럼 (제목·아티스트·발매연도/일·표지·추천 트랙·구매 링크)
-- null이면 VocaDB 값을 그대로 표시한다. 재실행해도 안전하다.
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "artist" TEXT;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "release_year" INTEGER;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "release_date" DATE;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "cover_url" TEXT;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "tracks" JSONB;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "purchase_links" JSONB;
