-- 명곡 랭킹 큐레이션 (연도·상하반기별 어드민 등록)
-- is_featured는 기간 단위 메인 노출 지정이다. 같은 기간 행 전체에
-- 동일하게 유지되며, 지정 기간은 어드민 API가 트랜잭션으로 하나만 남긴다.
-- 코드가 먼저 배포돼도 테이블이 없으면 공개 조회는 빈 목록으로 떨어지고
-- 메인 명곡 섹션은 숨겨지므로, 이 SQL은 배포 전후 어느 쪽에 실행해도 된다.
-- 단, 어드민 등록은 이 SQL 실행 후에만 동작한다.

CREATE TABLE IF NOT EXISTS "voca_classic" (
    "id" SERIAL NOT NULL,
    "year" INTEGER NOT NULL,
    "half" INTEGER NOT NULL,
    "rank" INTEGER NOT NULL,
    "video_id" TEXT NOT NULL,
    "comment" TEXT,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "voca_classic_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "voca_classic_year_half_rank_key"
    ON "voca_classic"("year", "half", "rank");
CREATE UNIQUE INDEX IF NOT EXISTS "voca_classic_year_half_video_id_key"
    ON "voca_classic"("year", "half", "video_id");
CREATE INDEX IF NOT EXISTS "voca_classic_year_half_rank_idx"
    ON "voca_classic"("year", "half", "rank");

-- 신규 권한 classics: 기존에 추천곡(picks) 권한이 있던 에디터에게
-- 명곡 랭킹 권한도 함께 부여해 접근이 끊기지 않게 한다.
UPDATE "auth_user"
SET "permissions" = array_append("permissions", 'classics')
WHERE "role" = 'STAFF'
  AND 'picks' = ANY("permissions")
  AND NOT ('classics' = ANY("permissions"));
