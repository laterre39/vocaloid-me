-- 앨범 종류·장르·사용 보컬로이드·참여 프로듀서 수정본 컬럼
-- null이면 VocaDB 값을 그대로 표시한다. 재실행해도 안전하다.
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "disc_type" TEXT;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "genres" TEXT;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "vocalists" TEXT;
ALTER TABLE "voca_album" ADD COLUMN IF NOT EXISTS "producers" TEXT;
