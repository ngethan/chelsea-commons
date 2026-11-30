-- A batch is a row: the payload rendered once and resent verbatim under its
-- own key, a lease that moves, and the key's age, which does not. From here
-- on `resend_id` is only Resend's id and `sent_at` only when it went.
--
-- The last statement is by hand: a row left `sending` by the old model holds
-- a batch key in `resend_id` and belongs to no batch, so nothing would ever
-- claim it. Whether it went out is not known, so it is not sent again.
CREATE TABLE "campaign_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"recipient_ids" uuid[] NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"attempted_at" timestamp with time zone,
	"error" text,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_recipient" ADD COLUMN "batch_id" uuid;--> statement-breakpoint
ALTER TABLE "campaign_batch" ADD CONSTRAINT "campaign_batch_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_batch_open_idx" ON "campaign_batch" USING btree ("campaign_id","settled_at");--> statement-breakpoint
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_batch_id_campaign_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."campaign_batch"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_recipient_batch_idx" ON "campaign_recipient" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "campaign_recipient_resend_idx" ON "campaign_recipient" USING btree ("resend_id");--> statement-breakpoint
UPDATE "campaign_recipient" SET "status" = 'failed', "resend_id" = NULL, "error" = 'Not known whether this went out, so it was not sent again.' WHERE "status" = 'sending' AND "batch_id" IS NULL;
