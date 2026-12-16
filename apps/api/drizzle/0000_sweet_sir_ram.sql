CREATE TYPE "public"."application_status_enum" AS ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."blocked_date_source_enum" AS ENUM('MANUAL', 'GIG_ACCEPTED');--> statement-breakpoint
CREATE TYPE "public"."dress_code_enum" AS ENUM('CASUAL', 'FORMAL', 'GALA', 'REGIONAL', 'ALL_BLACK', 'CUSTOM');--> statement-breakpoint
CREATE TYPE "public"."gig_status_enum" AS ENUM('OPEN', 'FILLED', 'CANCELLED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."instrument_category_enum" AS ENUM('PERCUSSION', 'STRINGS', 'WIND', 'KEYS', 'VOCALS');--> statement-breakpoint
CREATE TYPE "public"."plan_tier_enum" AS ENUM('FREE', 'PRO');--> statement-breakpoint
CREATE TYPE "public"."portfolio_platform_enum" AS ENUM('YOUTUBE', 'INSTAGRAM', 'TIKTOK', 'SPOTIFY', 'SOUNDCLOUD', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."priority_tier_enum" AS ENUM('FREE', 'BOOSTED', 'FEATURED');--> statement-breakpoint
CREATE TYPE "public"."proficiency_level_enum" AS ENUM('BASIC', 'INTERMEDIATE', 'ADVANCED', 'PRO');--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_family_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "refresh_tokens_expires_after_created_chk" CHECK ("refresh_tokens"."expires_at" > "refresh_tokens"."created_at")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "genres" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name" varchar(100) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "genres_slug_unique" UNIQUE("slug"),
	CONSTRAINT "genres_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "instruments" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name" varchar(100) NOT NULL,
	"category" "instrument_category_enum" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "instruments_slug_unique" UNIQUE("slug"),
	CONSTRAINT "instruments_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "municipalities" (
	"id" serial PRIMARY KEY NOT NULL,
	"state_id" integer NOT NULL,
	"name" varchar(140) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"is_priority" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "states" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(6) NOT NULL,
	"name" varchar(100) NOT NULL,
	"iana_timezone" varchar(64) NOT NULL,
	"is_priority" boolean DEFAULT false NOT NULL,
	CONSTRAINT "states_code_unique" UNIQUE("code"),
	CONSTRAINT "states_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "gig_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gig_id" uuid NOT NULL,
	"applicant_user_id" uuid NOT NULL,
	"matched_instrument_id" integer,
	"note" text,
	"status" "application_status_enum" DEFAULT 'PENDING' NOT NULL,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gig_genres" (
	"gig_id" uuid NOT NULL,
	"genre_id" integer NOT NULL,
	CONSTRAINT "gig_genres_gig_id_genre_id_pk" PRIMARY KEY("gig_id","genre_id")
);
--> statement-breakpoint
CREATE TABLE "gig_instruments" (
	"gig_id" uuid NOT NULL,
	"instrument_id" integer NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	CONSTRAINT "gig_instruments_gig_id_instrument_id_pk" PRIMARY KEY("gig_id","instrument_id")
);
--> statement-breakpoint
CREATE TABLE "gigs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_user_id" uuid NOT NULL,
	"municipality_id" integer NOT NULL,
	"title" varchar(120) NOT NULL,
	"zone_detail" varchar(140),
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"estimated_pay_mxn" integer NOT NULL,
	"dress_code" "dress_code_enum" DEFAULT 'CASUAL' NOT NULL,
	"dress_code_notes" varchar(160),
	"slots_needed" smallint DEFAULT 1 NOT NULL,
	"is_urgent" boolean DEFAULT false NOT NULL,
	"priority_tier" "priority_tier_enum" DEFAULT 'FREE' NOT NULL,
	"boost_expires_at" timestamp with time zone,
	"status" "gig_status_enum" DEFAULT 'OPEN' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gigs_ends_after_starts_chk" CHECK ("gigs"."ends_at" > "gigs"."starts_at"),
	CONSTRAINT "gigs_estimated_pay_positive_chk" CHECK ("gigs"."estimated_pay_mxn" > 0),
	CONSTRAINT "gigs_slots_needed_positive_chk" CHECK ("gigs"."slots_needed" >= 1)
);
--> statement-breakpoint
CREATE TABLE "musician_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"display_name" varchar(120) NOT NULL,
	"municipality_id" integer,
	"bio" text,
	"years_experience" smallint DEFAULT 0 NOT NULL,
	"whatsapp_phone" varchar(20),
	"owns_instrument" boolean DEFAULT true NOT NULL,
	"owns_transportation" boolean DEFAULT false NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"plan_tier" "plan_tier_enum" DEFAULT 'FREE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "musician_profiles_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "musician_profiles_years_experience_chk" CHECK ("musician_profiles"."years_experience" >= 0),
	CONSTRAINT "musician_profiles_bio_length_chk" CHECK ("musician_profiles"."bio" IS NULL OR char_length("musician_profiles"."bio") <= 500)
);
--> statement-breakpoint
CREATE TABLE "profile_blocked_dates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"source" "blocked_date_source_enum" DEFAULT 'MANUAL' NOT NULL,
	"gig_id" uuid,
	"reason" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_blocked_dates_ends_after_starts_chk" CHECK ("profile_blocked_dates"."ends_at" > "profile_blocked_dates"."starts_at"),
	CONSTRAINT "profile_blocked_dates_source_gig_consistency_chk" CHECK (("profile_blocked_dates"."source" = 'GIG_ACCEPTED') = ("profile_blocked_dates"."gig_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "profile_genres" (
	"profile_id" uuid NOT NULL,
	"genre_id" integer NOT NULL,
	CONSTRAINT "profile_genres_profile_id_genre_id_pk" PRIMARY KEY("profile_id","genre_id")
);
--> statement-breakpoint
CREATE TABLE "profile_instruments" (
	"profile_id" uuid NOT NULL,
	"instrument_id" integer NOT NULL,
	"proficiency_level" "proficiency_level_enum" DEFAULT 'INTERMEDIATE' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	CONSTRAINT "profile_instruments_profile_id_instrument_id_pk" PRIMARY KEY("profile_id","instrument_id")
);
--> statement-breakpoint
CREATE TABLE "profile_portfolio_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"platform" "portfolio_platform_enum" NOT NULL,
	"label" varchar(60) NOT NULL,
	"url" text NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "profile_portfolio_links_sort_order_chk" CHECK ("profile_portfolio_links"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "profile_weekly_availability" (
	"profile_id" uuid NOT NULL,
	"day_of_week" smallint NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	CONSTRAINT "profile_weekly_availability_profile_id_day_of_week_pk" PRIMARY KEY("profile_id","day_of_week"),
	CONSTRAINT "profile_weekly_availability_day_chk" CHECK ("profile_weekly_availability"."day_of_week" BETWEEN 1 AND 7),
	CONSTRAINT "profile_weekly_availability_end_after_start_chk" CHECK ("profile_weekly_availability"."end_time" > "profile_weekly_availability"."start_time")
);
--> statement-breakpoint
CREATE TABLE "local_sponsors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_name" varchar(140) NOT NULL,
	"category" varchar(60) NOT NULL,
	"state_id" integer NOT NULL,
	"municipality_id" integer,
	"whatsapp_url" text NOT NULL,
	"image_url" text,
	"active_until" timestamp with time zone,
	"impressions_count" integer DEFAULT 0 NOT NULL,
	"clicks_count" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "local_sponsors_impressions_non_negative_chk" CHECK ("local_sponsors"."impressions_count" >= 0),
	CONSTRAINT "local_sponsors_clicks_non_negative_chk" CHECK ("local_sponsors"."clicks_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "municipalities" ADD CONSTRAINT "municipalities_state_id_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_applications" ADD CONSTRAINT "gig_applications_gig_id_gigs_id_fk" FOREIGN KEY ("gig_id") REFERENCES "public"."gigs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_applications" ADD CONSTRAINT "gig_applications_applicant_user_id_users_id_fk" FOREIGN KEY ("applicant_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_applications" ADD CONSTRAINT "gig_applications_matched_instrument_id_instruments_id_fk" FOREIGN KEY ("matched_instrument_id") REFERENCES "public"."instruments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_genres" ADD CONSTRAINT "gig_genres_gig_id_gigs_id_fk" FOREIGN KEY ("gig_id") REFERENCES "public"."gigs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_genres" ADD CONSTRAINT "gig_genres_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_instruments" ADD CONSTRAINT "gig_instruments_gig_id_gigs_id_fk" FOREIGN KEY ("gig_id") REFERENCES "public"."gigs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gig_instruments" ADD CONSTRAINT "gig_instruments_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gigs" ADD CONSTRAINT "gigs_organizer_user_id_users_id_fk" FOREIGN KEY ("organizer_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gigs" ADD CONSTRAINT "gigs_municipality_id_municipalities_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipalities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "musician_profiles" ADD CONSTRAINT "musician_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "musician_profiles" ADD CONSTRAINT "musician_profiles_municipality_id_municipalities_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipalities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_blocked_dates" ADD CONSTRAINT "profile_blocked_dates_profile_id_musician_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."musician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_blocked_dates" ADD CONSTRAINT "profile_blocked_dates_gig_id_gigs_id_fk" FOREIGN KEY ("gig_id") REFERENCES "public"."gigs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_genres" ADD CONSTRAINT "profile_genres_profile_id_musician_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."musician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_genres" ADD CONSTRAINT "profile_genres_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_instruments" ADD CONSTRAINT "profile_instruments_profile_id_musician_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."musician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_instruments" ADD CONSTRAINT "profile_instruments_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_portfolio_links" ADD CONSTRAINT "profile_portfolio_links_profile_id_musician_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."musician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_weekly_availability" ADD CONSTRAINT "profile_weekly_availability_profile_id_musician_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."musician_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_sponsors" ADD CONSTRAINT "local_sponsors_state_id_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_sponsors" ADD CONSTRAINT "local_sponsors_municipality_id_municipalities_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipalities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_revoked_idx" ON "refresh_tokens" USING btree ("user_id","revoked_at");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_idx" ON "refresh_tokens" USING btree ("token_family_id");--> statement-breakpoint
CREATE INDEX "genres_sort_order_idx" ON "genres" USING btree ("sort_order","name");--> statement-breakpoint
CREATE INDEX "instruments_sort_order_idx" ON "instruments" USING btree ("sort_order","name");--> statement-breakpoint
CREATE UNIQUE INDEX "municipalities_state_slug_uq" ON "municipalities" USING btree ("state_id","slug");--> statement-breakpoint
CREATE INDEX "municipalities_state_priority_name_idx" ON "municipalities" USING btree ("state_id","is_priority","name");--> statement-breakpoint
CREATE UNIQUE INDEX "gig_applications_gig_applicant_uq" ON "gig_applications" USING btree ("gig_id","applicant_user_id");--> statement-breakpoint
CREATE INDEX "gig_applications_gig_status_created_idx" ON "gig_applications" USING btree ("gig_id","status","created_at");--> statement-breakpoint
CREATE INDEX "gig_applications_applicant_created_idx" ON "gig_applications" USING btree ("applicant_user_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "gig_genres_genre_gig_idx" ON "gig_genres" USING btree ("genre_id","gig_id");--> statement-breakpoint
CREATE INDEX "gig_instruments_instrument_gig_idx" ON "gig_instruments" USING btree ("instrument_id","gig_id");--> statement-breakpoint
CREATE INDEX "gigs_feed_priority_idx" ON "gigs" USING btree ("status","is_urgent" desc,"priority_tier" desc,"starts_at");--> statement-breakpoint
CREATE INDEX "gigs_municipality_status_starts_idx" ON "gigs" USING btree ("municipality_id","status","starts_at");--> statement-breakpoint
CREATE INDEX "gigs_organizer_created_idx" ON "gigs" USING btree ("organizer_user_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "musician_profiles_municipality_idx" ON "musician_profiles" USING btree ("municipality_id");--> statement-breakpoint
CREATE INDEX "profile_blocked_dates_range_idx" ON "profile_blocked_dates" USING btree ("profile_id","starts_at","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_blocked_dates_profile_gig_uq" ON "profile_blocked_dates" USING btree ("profile_id","gig_id") WHERE "profile_blocked_dates"."gig_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "profile_genres_genre_idx" ON "profile_genres" USING btree ("genre_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_instruments_one_primary_uq" ON "profile_instruments" USING btree ("profile_id") WHERE "profile_instruments"."is_primary" = true;--> statement-breakpoint
CREATE INDEX "profile_instruments_instrument_idx" ON "profile_instruments" USING btree ("instrument_id");--> statement-breakpoint
CREATE INDEX "profile_portfolio_links_profile_sort_idx" ON "profile_portfolio_links" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE INDEX "local_sponsors_active_geo_idx" ON "local_sponsors" USING btree ("is_active","state_id","municipality_id","active_until");