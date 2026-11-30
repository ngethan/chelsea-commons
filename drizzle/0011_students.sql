-- Students on the same list as everybody else: a coarse `segment` on the
-- contact (every row already here is `network` by the default), the fields
-- an application carries that a contact did not, the applications
-- themselves, and the tables a mass email will write to.
--
-- The last two statements are by hand, for the duplicate check on 0006's
-- trigram index: with `fastupdate` on, a bulk import parks its new names in
-- the index's pending list until the next vacuum, and every probe scans that
-- list linearly (2.9s for 2500 rows against 0.2s once merged). Off, each
-- insert goes into the index itself. If the schema is ever regenerated, keep
-- them.
CREATE TABLE "application" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"program" text NOT NULL,
	"cycle" text NOT NULL,
	"stage" text DEFAULT 'applied' NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "campaign_recipient" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"email" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"resend_id" text,
	"error" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "segment" text DEFAULT 'network' NOT NULL;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "university" text;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "unsubscribed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "application" ADD CONSTRAINT "application_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign" ADD CONSTRAINT "campaign_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_application_per_cycle" ON "application" USING btree ("contact_id","program","cycle");--> statement-breakpoint
CREATE INDEX "application_review_idx" ON "application" USING btree ("program","cycle","stage");--> statement-breakpoint
CREATE UNIQUE INDEX "one_recipient_per_campaign" ON "campaign_recipient" USING btree ("campaign_id","contact_id");--> statement-breakpoint
CREATE INDEX "campaign_recipient_status_idx" ON "campaign_recipient" USING btree ("campaign_id","status");--> statement-breakpoint
CREATE INDEX "contact_segment_idx" ON "contact" USING btree ("segment");--> statement-breakpoint
ALTER INDEX "contact_name_trgm_idx" SET (fastupdate = off);--> statement-breakpoint
SELECT gin_clean_pending_list('contact_name_trgm_idx');
