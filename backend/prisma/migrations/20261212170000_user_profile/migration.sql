-- My Profile: optional personal fields, profile photo and password-change marker.
-- Additive only: every column is nullable, so existing users and all other records are untouched.
ALTER TABLE "users"
  ADD COLUMN "phone" VARCHAR(20),
  ADD COLUMN "bio" VARCHAR(280),
  ADD COLUMN "avatar_url" VARCHAR(500),
  ADD COLUMN "avatar_storage_key" VARCHAR(300),
  ADD COLUMN "password_changed_at" TIMESTAMPTZ(3);

-- Phone: digits with optional leading +, spaces or hyphens (7 to 20 characters).
ALTER TABLE "users"
  ADD CONSTRAINT "users_phone_format_chk" CHECK ("phone" IS NULL OR "phone" ~ '^\+?[0-9][0-9 \-]{5,18}[0-9]$');

-- A storage key and a URL are set together or not at all.
ALTER TABLE "users"
  ADD CONSTRAINT "users_avatar_pair_chk" CHECK (("avatar_url" IS NULL) = ("avatar_storage_key" IS NULL));
