import type { Db } from "@/db";
import { application } from "@/db/schema";
import {
	APPLICATION_STAGE_LABEL,
	type ApplicationStage,
} from "@/lib/application";
import { asc, inArray, sql } from "drizzle-orm";
import type { ActivityEntry } from "./trpc/activity";

export async function canonicalLabels(
	db: Db,
	input: { program: string; cycle: string },
): Promise<{ program: string; cycle: string }> {
	const first = async (
		column: typeof application.program | typeof application.cycle,
		value: string,
	) => {
		const [row] = await db
			.select({ value: column })
			.from(application)
			.where(sql`lower(${column}) = ${value.toLowerCase()}`)
			.orderBy(asc(application.createdAt))
			.limit(1);
		return row?.value ?? value;
	};
	return {
		program: await first(application.program, input.program),
		cycle: await first(application.cycle, input.cycle),
	};
}

export async function setStages(
	db: Db,
	input: { ids: string[]; stage: ApplicationStage; actorUserId: string | null },
): Promise<ActivityEntry[]> {
	if (input.ids.length === 0) return [];
	const moved = await db.execute<{
		contact_id: string;
		program: string;
		cycle: string;
		before: ApplicationStage;
	}>(sql`
		with old as (
			select id, contact_id, program, cycle, stage
			from ${application}
			where ${inArray(application.id, input.ids)} and stage <> ${input.stage}
		)
		update ${application} a
		set stage = ${input.stage}, updated_at = now()
		from old
		where a.id = old.id
		returning old.contact_id, old.program, old.cycle, old.stage as before
	`);
	return moved.rows.map((row) => ({
		actorUserId: input.actorUserId,
		entityType: "contact",
		entityId: row.contact_id,
		verb: "updated",
		field: `${row.program} ${row.cycle} stage`,
		oldValue: APPLICATION_STAGE_LABEL[row.before],
		newValue: APPLICATION_STAGE_LABEL[input.stage],
	}));
}
