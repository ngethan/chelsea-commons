ALTER TABLE "organization" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
CREATE INDEX "organization_linkedin_idx" ON "organization" USING btree ("linkedin_url");