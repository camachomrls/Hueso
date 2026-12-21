CREATE TYPE "public"."direct_request_status_enum" AS ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "direct_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_id" uuid NOT NULL,
	"musician_id" uuid NOT NULL,
	"municipality_id" integer NOT NULL,
	"zone_detail" varchar(140),
	"instrument_id" integer NOT NULL,
	"genre_id" integer,
	"title" varchar(120) NOT NULL,
	"event_date" varchar(10) NOT NULL,
	"start_time" varchar(5) NOT NULL,
	"end_time" varchar(5) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"offered_pay_mxn" integer NOT NULL,
	"dress_code" "dress_code_enum" DEFAULT 'CASUAL' NOT NULL,
	"dress_code_notes" varchar(160),
	"notes" text,
	"response_note" text,
	"status" "direct_request_status_enum" DEFAULT 'PENDING' NOT NULL,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "direct_requests_no_self_chk" CHECK ("direct_requests"."requester_id" <> "direct_requests"."musician_id"),
	CONSTRAINT "direct_requests_ends_after_starts_chk" CHECK ("direct_requests"."ends_at" > "direct_requests"."starts_at"),
	CONSTRAINT "direct_requests_offered_pay_positive_chk" CHECK ("direct_requests"."offered_pay_mxn" > 0)
);
--> statement-breakpoint
ALTER TABLE "direct_requests" ADD CONSTRAINT "direct_requests_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_requests" ADD CONSTRAINT "direct_requests_musician_id_users_id_fk" FOREIGN KEY ("musician_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_requests" ADD CONSTRAINT "direct_requests_municipality_id_municipalities_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."municipalities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_requests" ADD CONSTRAINT "direct_requests_instrument_id_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."instruments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_requests" ADD CONSTRAINT "direct_requests_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_requests_musician_status_starts_idx" ON "direct_requests" USING btree ("musician_id","status","starts_at");--> statement-breakpoint
CREATE INDEX "direct_requests_requester_status_created_idx" ON "direct_requests" USING btree ("requester_id","status","created_at" desc);