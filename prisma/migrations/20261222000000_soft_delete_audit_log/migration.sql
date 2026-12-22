-- 콘텐츠 소프트 삭제(deleted_at) + 감사 로그
-- voca_news는 운영 DB에 없을 수 있어 모든 ALTER에 IF EXISTS를 붙인다.
-- 코드가 먼저 배포돼도 deleted_at 컬럼이 없으면 조회는 주입 없이 재시도하고
-- 삭제는 실제 삭제로 폴백하므로, 이 SQL은 배포 후 실행해도 된다.

ALTER TABLE IF EXISTS "voca_news" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_event" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_pick" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_community" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_birthday" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_site" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_playlist" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_album" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
ALTER TABLE IF EXISTS "voca_promo_popup" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "voca_audit_log" (
    "id" SERIAL NOT NULL,
    "actor_id" TEXT,
    "actor_name" TEXT,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resource_id" INTEGER,
    "label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voca_audit_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "voca_audit_log_created_at_idx" ON "voca_audit_log"("created_at");
