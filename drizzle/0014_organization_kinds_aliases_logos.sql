-- Universities become organizations with kind 'university', linked from
-- contact.university_id. contact.company and contact.university keep the
-- text as it was written, so text that names no record stays as typed;
-- the last statement fills company from the organization each contact is
-- at today, which until now was that text. Aliases are matched in memory,
-- so they get no index.
ALTER TABLE "contact" ADD COLUMN "company" text;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "university_id" uuid;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "kind" text DEFAULT 'company' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "aliases" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "logo_url" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "logo_style" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "logo_original_url" text;--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_university_id_organization_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_university_idx" ON "contact" USING btree ("university_id");--> statement-breakpoint
CREATE INDEX "organization_kind_idx" ON "organization" USING btree ("kind");--> statement-breakpoint
UPDATE "contact" SET "company" = "organization"."name" FROM "organization" WHERE "organization"."id" = "contact"."organization_id";
