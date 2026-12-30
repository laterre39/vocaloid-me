ALTER TABLE "auth_user" ADD COLUMN IF NOT EXISTS "favorite_vocaloid" TEXT;
ALTER TABLE "auth_user" ADD COLUMN IF NOT EXISTS "sns_url" TEXT;
