ALTER TABLE "application" ALTER COLUMN "answers" SET DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "campaign" ADD COLUMN "filter" jsonb;--> statement-breakpoint
UPDATE "application" SET "answers" = (SELECT coalesce(jsonb_agg(jsonb_build_object('question', "key", 'answer', "value")), '[]'::jsonb) FROM jsonb_each_text("answers")) WHERE jsonb_typeof("answers") = 'object';
