import { db } from "@/db";
import { activity } from "@/db/schema";
import { changedFields } from "@/lib/field-changes";

export type EntityType =
	| "contact"
	| "organization"
	| "post"
	| "link"
	| "invite"
	| "tag"
	| "application"
	| "event";

export type ActivityEntry = {
	actorUserId: string | null;
	entityType: EntityType;
	entityId: string;
	verb: string;
	field?: string | null;
	oldValue?: string | null;
	newValue?: string | null;
};

export async function logActivity(entries: ActivityEntry | ActivityEntry[]) {
	const rows = Array.isArray(entries) ? entries : [entries];
	if (rows.length === 0) return;

	try {
		await db()
			.insert(activity)
			.values(
				rows.map((row) => ({
					actorUserId: row.actorUserId,
					entityType: row.entityType,
					entityId: row.entityId,
					verb: row.verb,
					field: row.field ?? null,
					oldValue: row.oldValue ?? null,
					newValue: row.newValue ?? null,
				})),
			);
	} catch (err) {
		console.error("[activity] failed to write", err);
	}
}

export function fieldChanges<T extends Record<string, unknown>>(
	base: Omit<ActivityEntry, "verb" | "field" | "oldValue" | "newValue">,
	before: T,
	after: Partial<T>,
	fields: Array<keyof T & string>,
): ActivityEntry[] {
	return changedFields(before, after, fields).map(({ field, from, to }) => ({
		...base,
		verb: "updated",
		field,
		oldValue: from,
		newValue: to,
	}));
}
