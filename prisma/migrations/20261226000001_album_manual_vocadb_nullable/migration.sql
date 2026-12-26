-- VocaDB에 없는 앨범 직접 등록: vocadb_id를 nullable로 바꾼다.
-- 이미 nullable인 상태에서 다시 실행해도 오류 없이 지나간다.
ALTER TABLE "voca_album" ALTER COLUMN "vocadb_id" DROP NOT NULL;
