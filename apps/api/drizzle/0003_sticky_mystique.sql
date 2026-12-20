ALTER TYPE "public"."portfolio_platform_enum" ADD VALUE 'FACEBOOK';--> statement-breakpoint
ALTER TYPE "public"."portfolio_platform_enum" ADD VALUE 'WEBSITE';--> statement-breakpoint
ALTER TABLE "musician_profiles" DROP CONSTRAINT "musician_profiles_bio_length_chk";--> statement-breakpoint
ALTER TABLE "musician_profiles" ADD COLUMN "avatar_url" text;--> statement-breakpoint
ALTER TABLE "musician_profiles" ADD CONSTRAINT "musician_profiles_bio_length_chk" CHECK ("musician_profiles"."bio" IS NULL OR char_length("musician_profiles"."bio") <= 600);