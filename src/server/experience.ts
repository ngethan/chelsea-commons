import type { Db } from "@/db";
import { contact, experience, organization } from "@/db/schema";
import type { ExperienceInput } from "@/lib/experience";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

export const byRecency = [
	sql`${experience.listed} asc nulls last`,
	desc(sql`experience_recency(${experience.startOn}, ${experience.endOn})`),
	desc(experience.createdAt),
	asc(experience.id),
];

export async function experiencesOf(db: Db, contactIds: string[]) {
	if (contactIds.length === 0) return [];
	return db
		.select({
			id: experience.id,
			contactId: experience.contactId,
			kind: experience.kind,
			organizationId: experience.organizationId,
			organizationName: organization.name,
			logoUrl: organization.logoUrl,
			logoStyle: organization.logoStyle,
			name: experience.name,
			title: experience.title,
			startOn: experience.startOn,
			endOn: experience.endOn,
			program: experience.program,
			cycle: experience.cycle,
		})
		.from(experience)
		.leftJoin(organization, eq(organization.id, experience.organizationId))
		.where(inArray(experience.contactId, contactIds))
		.orderBy(...byRecency);
}

export function experienceLabel(
	e: Pick<ExperienceInput, "title"> & { organization: string | null },
) {
	return [e.title, e.organization].filter(Boolean).join(" at ") || "an entry";
}

export function peopleAt(db: Db, organizationIds: string[]) {
	return db
		.selectDistinct({
			organizationId: experience.organizationId,
			id: contact.id,
			name: contact.name,
			email: contact.email,
		})
		.from(experience)
		.innerJoin(
			contact,
			and(eq(contact.id, experience.contactId), isNull(contact.deletedAt)),
		)
		.where(inArray(experience.organizationId, organizationIds));
}

export const idsOf = (rows: Array<{ id: string }>) => [
	...new Set(rows.map((r) => r.id)),
];
