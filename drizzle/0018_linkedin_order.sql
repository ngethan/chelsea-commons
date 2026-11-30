ALTER TABLE "experience" ADD COLUMN "listed" integer;--> statement-breakpoint
CREATE OR REPLACE FUNCTION "contact_pointer_refresh"("target" uuid) RETURNS void
LANGUAGE sql AS $$
	UPDATE "contact" SET
		"organization_id" = "w"."organization_id",
		"company" = "w"."name",
		"title" = "w"."title",
		"university_id" = "e"."organization_id",
		"university" = "e"."name"
	FROM (SELECT 1) AS "one"
	LEFT JOIN LATERAL (
		SELECT "x"."organization_id", coalesce("x"."name", "o"."name") AS "name", "x"."title"
		FROM "experience" "x" LEFT JOIN "organization" "o" ON "o"."id" = "x"."organization_id"
		WHERE "x"."contact_id" = "target" AND "x"."kind" = 'work'
		ORDER BY "x"."listed" ASC NULLS LAST, experience_recency("x"."start_on", "x"."end_on") DESC, "x"."created_at" DESC, "x"."id"
		LIMIT 1
	) "w" ON true
	LEFT JOIN LATERAL (
		SELECT "x"."organization_id", coalesce("x"."name", "o"."name") AS "name"
		FROM "experience" "x" LEFT JOIN "organization" "o" ON "o"."id" = "x"."organization_id"
		WHERE "x"."contact_id" = "target" AND "x"."kind" = 'education'
		ORDER BY "x"."listed" ASC NULLS LAST, experience_recency("x"."start_on", "x"."end_on") DESC, "x"."created_at" DESC, "x"."id"
		LIMIT 1
	) "e" ON true
	WHERE "contact"."id" = "target"
$$;
