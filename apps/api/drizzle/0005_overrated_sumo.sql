CREATE TYPE "public"."review_source_type_enum" AS ENUM('GIG', 'DIRECT_REQUEST');--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_type" "review_source_type_enum" NOT NULL,
	"gig_id" uuid,
	"direct_request_id" uuid,
	"reviewer_id" uuid NOT NULL,
	"reviewee_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_no_self_chk" CHECK ("reviews"."reviewer_id" <> "reviews"."reviewee_id"),
	CONSTRAINT "reviews_rating_range_chk" CHECK ("reviews"."rating" >= 1 AND "reviews"."rating" <= 5),
	CONSTRAINT "reviews_comment_length_chk" CHECK ("reviews"."comment" IS NULL OR char_length("reviews"."comment") <= 500),
	CONSTRAINT "reviews_source_xor_chk" CHECK (("reviews"."source_type" = 'GIG' AND "reviews"."gig_id" IS NOT NULL AND "reviews"."direct_request_id" IS NULL) OR ("reviews"."source_type" = 'DIRECT_REQUEST' AND "reviews"."direct_request_id" IS NOT NULL AND "reviews"."gig_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_gig_id_gigs_id_fk" FOREIGN KEY ("gig_id") REFERENCES "public"."gigs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_direct_request_id_direct_requests_id_fk" FOREIGN KEY ("direct_request_id") REFERENCES "public"."direct_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewee_id_users_id_fk" FOREIGN KEY ("reviewee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_reviewer_reviewee_gig_uq" ON "reviews" USING btree ("reviewer_id","reviewee_id","gig_id") WHERE "reviews"."gig_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_reviewer_reviewee_direct_uq" ON "reviews" USING btree ("reviewer_id","reviewee_id","direct_request_id") WHERE "reviews"."direct_request_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "reviews_reviewee_created_idx" ON "reviews" USING btree ("reviewee_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "reviews_reviewer_created_idx" ON "reviews" USING btree ("reviewer_id","created_at" desc);