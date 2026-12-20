-- 유저별 어드민 기능 권한 (picks, playlists, albums, events, news,
-- birthdays, promoPopups, communities, sites, users)
ALTER TABLE "auth_user"
  ADD COLUMN IF NOT EXISTS "permissions" TEXT[] NOT NULL DEFAULT '{}';

-- 기존 에디터(STAFF)는 전체 권한으로 백필해 기존 동작을 유지한다.
-- 이후 유저 관리 화면에서 개별 조정한다.
UPDATE "auth_user"
SET "permissions" = ARRAY[
  'picks', 'playlists', 'albums', 'events', 'news',
  'birthdays', 'promoPopups', 'communities', 'sites', 'users'
]
WHERE "role" = 'STAFF';
