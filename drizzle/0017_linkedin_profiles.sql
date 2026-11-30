CREATE TABLE "profile_snapshot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"url" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text NOT NULL,
	"raw" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"cost_usd" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "image" text;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "linkedin_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "linkedin_outcome" text;--> statement-breakpoint
ALTER TABLE "profile_snapshot" ADD CONSTRAINT "profile_snapshot_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profile_snapshot_contact_idx" ON "profile_snapshot" USING btree ("contact_id","fetched_at" DESC NULLS LAST);