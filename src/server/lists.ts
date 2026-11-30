import type { Db } from "@/db";
import {
	application,
	contact,
	experience,
	interaction,
	organization,
} from "@/db/schema";
import { APPLICATION_STAGES } from "@/lib/application";
import type { ExperiencePhase } from "@/lib/experience";
import { LINKEDIN_OUTCOMES } from "@/lib/linkedin-profile";
import {
	APPLICATION_SORTS,
	CONTACT_SORTS,
	ORGANIZATION_SORTS,
} from "@/lib/list-sorts";
import { ORGANIZATION_KINDS } from "@/lib/organization-kind";
import { SEGMENTS } from "@/lib/segment";
import type { ContactStatus } from "@/lib/status";
import {
	type Key,
	contains,
	keysOf,
	ordering,
	pageInput,
	pageOf,
	resume,
	sortInput,
} from "@/server/keyset";
import {
	type SQL,
	and,
	arrayOverlaps,
	eq,
	ilike,
	inArray,
	isNull,
	max,
	or,
	sql,
} from "drizzle-orm";
import { QueryBuilder, type SelectedFields, alias } from "drizzle-orm/pg-core";
import { z } from "zod";

const qb = new QueryBuilder();

const touch = qb
	.select({
		contactId: interaction.contactId,
		at: max(interaction.occurredAt).as("last_touch"),
	})
	.from(interaction)
	.groupBy(interaction.contactId)
	.as("touch");

const personKey = sql`lower(coalesce(${contact.name}, ${contact.email}))`;

const asc = (by: Key["by"], type: Key["type"]): Key => ({
	by,
	dir: "asc",
	type,
});

const needleOf = (q: string | undefined) => {
	const needle = q?.trim().toLowerCase();
	return needle ? contains(needle) : null;
};

export const BULK_MAX = 10_000;
const bulkIds = z.array(z.uuid()).max(BULK_MAX);

const targetOf = <F extends z.ZodType>(filter: F) =>
	z.union([
		z.object({ ids: bulkIds.min(1) }),
		z.object({ filter, except: bulkIds.default([]) }),
	]);

type Target<F> = { ids: string[] } | { filter: F; except: string[] };

async function idsOf<F>(
	t: Target<F>,
	rows: (f: F) => Promise<{ id: string }[]>,
) {
	if ("ids" in t) return t.ids;
	const skip = new Set(t.except);
	return (await rows(t.filter)).map((r) => r.id).filter((id) => !skip.has(id));
}

const csv = (values: string[]) =>
	sql.join(
		values.map((v) => sql`lower(${v})`),
		sql`, `,
	);

export const contactFilter = z.object({
	segment: z.enum(SEGMENTS).optional(),
	q: z.string().max(200).optional(),
	statuses: z.array(z.string().max(40)).max(50).optional(),
	pocs: z.array(z.string().max(200)).max(200).optional(),
	tags: z.array(z.string().max(100)).max(200).optional(),
	orgs: z.array(z.string().max(100)).max(500).optional(),
	linkedin: z.array(z.enum(LINKEDIN_OUTCOMES)).max(4).optional(),
});
export type ContactQuery = z.infer<typeof contactFilter>;
export const contactTarget = targetOf(contactFilter);

export const contactPageInput = contactFilter.extend({
	sort: sortInput(CONTACT_SORTS),
	...pageInput,
});

const contactBase = <S extends SelectedFields>(db: Db, fields: S) =>
	db
		.select(fields)
		.from(contact)
		.leftJoin(organization, eq(organization.id, contact.organizationId));

const contactColumns = {
	id: contact.id,
	name: contact.name,
	email: contact.email,
	image: contact.image,
	title: contact.title,
	phone: contact.phone,
	phoneUnverified: contact.phoneUnverified,
	status: contact.status,
	segment: contact.segment,
	university: contact.university,
	linkedinUrl: contact.linkedinUrl,
	tags: contact.tags,
	pocs: contact.pocs,
	createdAt: contact.createdAt,
	organizationId: contact.organizationId,
	organizationName: organization.name,
	organizationLogo: organization.logoUrl,
	organizationLogoStyle: organization.logoStyle,
	company: contact.company,
	lastTouch: sql<string | null>`${touch.at}`,
};

const contactScope = (f: ContactQuery) =>
	and(
		isNull(contact.deletedAt),
		f.segment ? eq(contact.segment, f.segment) : undefined,
	);

export function contactWhere(f: ContactQuery): SQL | undefined {
	const like = needleOf(f.q);
	return and(
		contactScope(f),
		f.statuses?.length
			? inArray(contact.status, f.statuses as ContactStatus[])
			: undefined,
		f.pocs?.length ? arrayOverlaps(contact.pocs, f.pocs) : undefined,
		f.tags?.length
			? sql`exists (select 1 from unnest(${contact.tags}) as t(name) where lower(t.name) in (${csv(f.tags)}))`
			: undefined,
		f.orgs?.length
			? inArray(sql`coalesce(${contact.organizationId}::text, '')`, f.orgs)
			: undefined,
		f.linkedin?.length
			? inArray(contact.linkedinOutcome, f.linkedin)
			: undefined,
		like
			? or(
					ilike(contact.name, like),
					ilike(contact.email, like),
					ilike(contact.title, like),
					ilike(organization.name, like),
					sql`exists (select 1 from unnest(${contact.tags} || ${contact.pocs}) as f(value) where f.value ilike ${like})`,
				)
			: undefined,
	);
}

function contactKeys(sort: z.infer<typeof contactPageInput>["sort"]): Key[] {
	const byName = [asc(personKey, "text"), asc(contact.id, "uuid")];
	return sort
		? [{ by: touch.at, dir: sort.dir, type: "timestamptz" }, ...byName]
		: byName;
}

export async function contactPage(
	db: Db,
	input: z.infer<typeof contactPageInput>,
) {
	const keys = contactKeys(input.sort);
	const fetched = await contactBase(db, { ...contactColumns, at: keysOf(keys) })
		.leftJoin(touch, eq(touch.contactId, contact.id))
		.where(and(contactWhere(input), resume(input.cursor, keys)))
		.orderBy(...ordering(keys))
		.limit(input.limit + 1);
	const page = pageOf(fetched, input.limit);
	return {
		...page,
		counts: input.cursor ? null : await contactCounts(db, input),
	};
}

async function contactCounts(db: Db, f: ContactQuery) {
	const [row] = await contactBase(db, {
		matching: sql<number>`(count(*) filter (where ${contactWhere(f)}))::int`,
		total: sql<number>`count(*)::int`,
	}).where(contactScope(f));
	return row;
}

export const contactTargetIds = (db: Db, t: z.infer<typeof contactTarget>) =>
	idsOf(t, (f) => contactBase(db, { id: contact.id }).where(contactWhere(f)));

export const allContacts = (db: Db, f: Pick<ContactQuery, "segment">) =>
	contactBase(db, contactColumns)
		.leftJoin(touch, eq(touch.contactId, contact.id))
		.where(contactScope(f))
		.orderBy(personKey, contact.id);

export function contactOrganizations(db: Db, f: Pick<ContactQuery, "segment">) {
	return db
		.selectDistinct({
			organizationId: organization.id,
			organizationName: organization.name,
		})
		.from(contact)
		.innerJoin(organization, eq(organization.id, contact.organizationId))
		.where(contactScope(f))
		.orderBy(organization.name, organization.id);
}

export const organizationFilter = z.object({
	kind: z.enum(ORGANIZATION_KINDS).default("company"),
	q: z.string().max(200).optional(),
});
export type OrganizationQuery = z.input<typeof organizationFilter>;
export const organizationTarget = targetOf(organizationFilter);

export const organizationPageInput = organizationFilter.extend({
	sort: sortInput(ORGANIZATION_SORTS),
	...pageInput,
});

function organizationWhere(f: z.infer<typeof organizationFilter>) {
	const like = needleOf(f.q);
	return and(
		eq(organization.kind, f.kind),
		like
			? or(ilike(organization.name, like), ilike(organization.domain, like))
			: undefined,
	);
}

export const experiencePhaseSql = sql<ExperiencePhase>`case
	when ${experience.startOn} > left(to_char(now(), 'YYYY-MM'), length(${experience.startOn})) then 'incoming'
	when ${experience.endOn} < left(to_char(now(), 'YYYY-MM'), length(${experience.endOn})) then 'past'
	when ${experience.endOn} is not null or ${experience.startOn} is not null then 'current'
	when ${experience.organizationId} in (${contact.organizationId}, ${contact.universityId}) then 'current'
	else 'past'
end`;

const organizationsListed = (db: Db, where: SQL | undefined) =>
	db
		.select({
			id: organization.id,
			name: organization.name,
			domain: organization.domain,
			notes: organization.notes,
			kind: organization.kind,
			aliases: organization.aliases,
			logoUrl: organization.logoUrl,
			logoStyle: organization.logoStyle,
			createdAt: organization.createdAt,
			contacts: sql<number>`count(distinct ${contact.id})::int`.as("contacts"),
			current:
				sql<number>`(count(distinct ${contact.id}) filter (where ${experiencePhaseSql} = 'current'))::int`.as(
					"current",
				),
		})
		.from(organization)
		.leftJoin(experience, eq(experience.organizationId, organization.id))
		.leftJoin(
			contact,
			and(eq(contact.id, experience.contactId), isNull(contact.deletedAt)),
		)
		.where(where)
		.groupBy(organization.id);

export const allOrganizations = (db: Db) =>
	organizationsListed(db, undefined).orderBy(organization.name);

export async function organizationPage(
	db: Db,
	input: z.infer<typeof organizationPageInput>,
) {
	const listed = organizationsListed(db, organizationWhere(input)).as("listed");

	const byName = [asc(listed.name, "text"), asc(listed.id, "uuid")];
	const keys: Key[] = input.sort
		? [
				{
					by: input.sort.key === "current" ? listed.current : listed.contacts,
					dir: input.sort.dir,
					type: "bigint",
				},
				...byName,
			]
		: byName;

	const fetched = await db
		.select({
			id: listed.id,
			name: listed.name,
			domain: listed.domain,
			notes: listed.notes,
			kind: listed.kind,
			aliases: listed.aliases,
			logoUrl: listed.logoUrl,
			logoStyle: listed.logoStyle,
			createdAt: listed.createdAt,
			contacts: listed.contacts,
			current: listed.current,
			at: keysOf(keys),
		})
		.from(listed)
		.where(resume(input.cursor, keys))
		.orderBy(...ordering(keys))
		.limit(input.limit + 1);

	const page = pageOf(fetched, input.limit);
	return {
		...page,
		counts: input.cursor ? null : await organizationCounts(db, input),
	};
}

async function organizationCounts(
	db: Db,
	f: z.infer<typeof organizationFilter>,
) {
	const [row] = await db
		.select({
			matching: sql<number>`(count(*) filter (where ${organizationWhere(f)}))::int`,
			total: sql<number>`count(*)::int`,
		})
		.from(organization)
		.where(eq(organization.kind, f.kind));
	return row;
}

export const organizationTargetIds = (
	db: Db,
	t: z.infer<typeof organizationTarget>,
) =>
	idsOf(t, (f) =>
		db
			.select({ id: organization.id })
			.from(organization)
			.where(organizationWhere(f)),
	);

const university = alias(organization, "university");

export const applicationFilter = z.object({
	program: z.string().max(200).optional(),
	cycle: z.string().max(200).optional(),
	q: z.string().max(200).optional(),
	stages: z.array(z.enum(APPLICATION_STAGES)).max(20).optional(),
});
export type ApplicationQuery = z.infer<typeof applicationFilter>;
export const applicationTarget = targetOf(applicationFilter);

export const applicationPageInput = applicationFilter.extend({
	sort: sortInput(APPLICATION_SORTS),
	...pageInput,
});

const applicationScope = (f: ApplicationQuery) =>
	and(
		f.program === undefined ? undefined : eq(application.program, f.program),
		f.cycle === undefined ? undefined : eq(application.cycle, f.cycle),
		isNull(contact.deletedAt),
	);

function applicationWhere(f: ApplicationQuery) {
	const like = needleOf(f.q);
	return and(
		applicationScope(f),
		f.stages?.length ? inArray(application.stage, f.stages) : undefined,
		like
			? or(
					ilike(contact.name, like),
					ilike(contact.email, like),
					ilike(contact.university, like),
					ilike(organization.name, like),
					ilike(contact.title, like),
				)
			: undefined,
	);
}

function applicationKeys(
	sort: z.infer<typeof applicationPageInput>["sort"],
): Key[] {
	const submitted = (dir: Key["dir"]): Key => ({
		by: application.submittedAt,
		dir,
		type: "timestamptz",
	});
	const tail = [asc(personKey, "text"), asc(application.id, "uuid")];
	if (sort?.key === "submitted") return [submitted(sort.dir), ...tail];
	if (sort?.key === "lastTouch")
		return [
			{ by: touch.at, dir: sort.dir, type: "timestamptz" },
			submitted("asc"),
			...tail,
		];
	return [submitted("asc"), ...tail];
}

function reviewRows(db: Db, keys: Key[]) {
	return db
		.select({
			id: application.id,
			contactId: application.contactId,
			program: application.program,
			cycle: application.cycle,
			stage: application.stage,
			submittedAt: application.submittedAt,
			name: contact.name,
			email: contact.email,
			image: contact.image,
			linkedinUrl: contact.linkedinUrl,
			university: contact.university,
			universityId: contact.universityId,
			universityName: university.name,
			universityLogo: university.logoUrl,
			universityLogoStyle: university.logoStyle,
			title: contact.title,
			organizationId: contact.organizationId,
			organizationName: organization.name,
			company: contact.company,
			organizationLogo: organization.logoUrl,
			organizationLogoStyle: organization.logoStyle,
			lastTouch: touch.at,
			at: keysOf(keys),
		})
		.from(application)
		.innerJoin(contact, eq(contact.id, application.contactId))
		.leftJoin(organization, eq(organization.id, contact.organizationId))
		.leftJoin(university, eq(university.id, contact.universityId))
		.leftJoin(touch, eq(touch.contactId, contact.id));
}

export async function applicationPage(
	db: Db,
	input: z.infer<typeof applicationPageInput>,
) {
	const keys = applicationKeys(input.sort);
	const fetched = await reviewRows(db, keys)
		.where(and(applicationWhere(input), resume(input.cursor, keys)))
		.orderBy(...ordering(keys))
		.limit(input.limit + 1);
	const page = pageOf(fetched, input.limit);
	return {
		...page,
		counts: input.cursor ? null : await applicationCounts(db, input),
	};
}

export async function applicationRow(db: Db, id: string) {
	const [row] = await reviewRows(db, [asc(application.id, "uuid")]).where(
		and(eq(application.id, id), isNull(contact.deletedAt)),
	);
	if (!row) return null;
	const { at: _, ...rest } = row;
	return rest;
}

async function applicationCounts(db: Db, f: ApplicationQuery) {
	const rows = await db
		.select({
			stage: application.stage,
			total: sql<number>`count(*)::int`,
			matching: sql<number>`(count(*) filter (where ${applicationWhere(f)}))::int`,
		})
		.from(application)
		.innerJoin(contact, eq(contact.id, application.contactId))
		.leftJoin(organization, eq(organization.id, contact.organizationId))
		.where(applicationScope(f))
		.groupBy(application.stage);
	return {
		total: rows.reduce((n, r) => n + r.total, 0),
		matching: rows.reduce((n, r) => n + r.matching, 0),
		byStage: Object.fromEntries(rows.map((r) => [r.stage, r.total])),
	};
}

export const applicationTargetIds = (
	db: Db,
	t: z.infer<typeof applicationTarget>,
) =>
	idsOf(t, (f) =>
		db
			.select({ id: application.id })
			.from(application)
			.innerJoin(contact, eq(contact.id, application.contactId))
			.leftJoin(organization, eq(organization.id, contact.organizationId))
			.where(applicationWhere(f)),
	);
