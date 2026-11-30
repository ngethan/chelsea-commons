import type { Db } from "@/db";
import {
	application,
	campaignRecipient,
	contact,
	duplicateDismissal,
	eventGuest,
	experience,
	interaction,
	link,
	organization,
} from "@/db/schema";
import { isProfileKey, linkedinProfile } from "@/lib/linkedin";
import { phonePatch } from "@/lib/phone";
import {
	holdsAnyAddress,
	holdsLinkedin,
	rethrowIdentityTaken,
} from "@/server/contacts-by-address";
import { resolvePocs } from "@/server/pocs";
import { TRPCError } from "@trpc/server";
import {
	type SQL,
	and,
	asc,
	desc,
	eq,
	inArray,
	isNull,
	ne,
	or,
	sql,
} from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

export const FUZZY_HIGH = 0.7;
const FUZZY_LOW = 0.5;

function normalizeName(name: string | null) {
	return (name ?? "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]/gu, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function pairKey(a: string, b: string) {
	return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export type Candidate = {
	id: string;
	name: string | null;
	email: string | null;
	phone: string | null;
	linkedinUrl: string | null;
	alternateEmails: string[];
	createdAt: Date;
};

export type AlikePair = {
	a: string;
	b: string;
	similarity: number;
	sameOrganization: boolean;
	sameUniversity: boolean;
};

export const DUPLICATE_REASONS = [
	"linkedin",
	"address",
	"phone",
	"name",
	"similar name",
	"similar name, same company",
	"similar name, same university",
] as const;
export type DuplicateReason = (typeof DUPLICATE_REASONS)[number];

export function groupDuplicates<T extends Candidate>(
	rows: T[],
	alike: AlikePair[],
	dismissed: Array<{ a: string; b: string }>,
): Array<{ contacts: T[]; reasons: DuplicateReason[] }> {
	const refused = new Set(dismissed.map((d) => pairKey(d.a, d.b)));
	const pairs: Array<[string, string, DuplicateReason]> = [];
	const flag = (a: string, b: string, reason: DuplicateReason) => {
		if (a !== b && !refused.has(pairKey(a, b))) pairs.push([a, b, reason]);
	};

	const groupsOf = new Map<
		string,
		{ reason: DuplicateReason; ids: string[] }
	>();
	const add = (reason: DuplicateReason, value: string, id: string) => {
		const key = `${reason}\u0000${value}`;
		const group = groupsOf.get(key) ?? { reason, ids: [] };
		group.ids.push(id);
		groupsOf.set(key, group);
	};
	const byEmail = new Map<string, string>();
	for (const row of rows) {
		const name = normalizeName(row.name);
		if (name) add("name", name, row.id);
		if (row.phone) add("phone", row.phone, row.id);
		if (isProfileKey(row.linkedinUrl)) add("linkedin", row.linkedinUrl, row.id);
		if (row.email) byEmail.set(row.email.toLowerCase(), row.id);
	}
	for (const { reason, ids } of groupsOf.values())
		for (const a of ids) for (const b of ids) if (a < b) flag(a, b, reason);
	for (const row of rows)
		for (const alt of row.alternateEmails) {
			const owner = byEmail.get(alt.toLowerCase());
			if (owner) flag(row.id, owner, "address");
		}
	for (const pair of alike) {
		if (pair.similarity >= FUZZY_HIGH) flag(pair.a, pair.b, "similar name");
		else if (pair.sameOrganization)
			flag(pair.a, pair.b, "similar name, same company");
		else if (pair.sameUniversity)
			flag(pair.a, pair.b, "similar name, same university");
	}

	const parent = new Map<string, string>();
	const find = (x: string): string => {
		const p = parent.get(x) ?? x;
		if (p === x) return x;
		const root = find(p);
		parent.set(x, root);
		return root;
	};
	for (const [a, b] of pairs) parent.set(find(a), find(b));

	const byId = new Map(rows.map((r) => [r.id, r]));
	const groups = new Map<
		string,
		{ contacts: Set<T>; reasons: Set<DuplicateReason> }
	>();
	for (const [a, b, reason] of pairs) {
		const group = groups.get(find(a)) ?? {
			contacts: new Set<T>(),
			reasons: new Set<DuplicateReason>(),
		};
		for (const id of [a, b]) {
			const row = byId.get(id);
			if (row) group.contacts.add(row);
		}
		group.reasons.add(reason);
		groups.set(find(a), group);
	}
	return [...groups.values()].map((group) => ({
		contacts: [...group.contacts].sort(
			(x, y) => x.createdAt.getTime() - y.createdAt.getTime(),
		),
		reasons: DUPLICATE_REASONS.filter((r) => group.reasons.has(r)),
	}));
}

type Contact = typeof contact.$inferSelect;

export type Mergeable = Pick<
	Contact,
	| "name"
	| "email"
	| "phone"
	| "phoneUnverified"
	| "status"
	| "segment"
	| "linkedinUrl"
	| "unsubscribedAt"
	| "tags"
	| "pocs"
	| "alternateEmails"
	| "notes"
>;

function union(...lists: string[][]) {
	const seen = new Set<string>();
	return lists.flat().filter((v) => {
		const k = v.toLowerCase();
		if (seen.has(k)) return false;
		seen.add(k);
		return true;
	});
}

export function mergeFields(keep: Mergeable, drop: Mergeable): Mergeable {
	const email = keep.email ?? drop.email;
	return {
		name: keep.name ?? drop.name,
		email,
		phone: keep.phone,
		phoneUnverified: keep.phoneUnverified,
		...phonePatch(keep, { e164: drop.phone, typed: drop.phoneUnverified }),
		status:
			keep.status === "prospect" && drop.status !== "prospect"
				? drop.status
				: keep.status,
		segment: keep.segment === "network" ? drop.segment : keep.segment,
		linkedinUrl: keep.linkedinUrl ?? drop.linkedinUrl,
		unsubscribedAt: keep.unsubscribedAt ?? drop.unsubscribedAt,
		tags: union(keep.tags, drop.tags),
		pocs: union(keep.pocs, drop.pocs),
		alternateEmails: union(
			keep.alternateEmails,
			drop.alternateEmails,
			[keep.email, drop.email].filter((e): e is string => Boolean(e)),
		).filter((e) => e.toLowerCase() !== email?.toLowerCase()),
		notes:
			keep.notes && drop.notes
				? `${keep.notes}\n\n${drop.notes}`
				: (keep.notes ?? drop.notes),
	};
}

export async function findTwins(
	db: Db,
	input: {
		name?: string;
		email?: string;
		linkedinUrl?: string;
		exceptId?: string;
	},
) {
	const name = (input.name ?? "").trim().toLowerCase();
	const email = (input.email ?? "").trim().toLowerCase();
	const profile = linkedinProfile(input.linkedinUrl);
	const byName = name.length >= 3;
	const byEmail = email.includes("@");
	if (!byName && !byEmail && !profile) return [];

	const holds =
		byEmail || profile
			? (or(
					byEmail ? holdsAnyAddress([email]) : undefined,
					profile ? holdsLinkedin([profile]) : undefined,
				) as SQL)
			: null;
	const similarity = byName
		? sql`similarity(lower(${contact.name}), ${name})`
		: null;

	return db
		.select({
			id: contact.id,
			name: contact.name,
			email: contact.email,
			image: contact.image,
			organizationName: organization.name,
		})
		.from(contact)
		.leftJoin(organization, eq(organization.id, contact.organizationId))
		.where(
			and(
				isNull(contact.deletedAt),
				input.exceptId ? ne(contact.id, input.exceptId) : undefined,
				or(
					holds ?? undefined,
					similarity
						? sql`(lower(${contact.name}) % ${name} and ${similarity} >= ${FUZZY_LOW})`
						: undefined,
				),
			),
		)
		.orderBy(
			...(holds ? [desc(holds)] : []),
			...(similarity ? [desc(similarity)] : []),
			asc(contact.createdAt),
		)
		.limit(5);
}

export async function findDuplicates(db: Db) {
	const [rows, dismissed, alike] = await Promise.all([
		db
			.select({
				id: contact.id,
				name: contact.name,
				email: contact.email,
				image: contact.image,
				title: contact.title,
				phone: contact.phone,
				linkedinUrl: contact.linkedinUrl,
				alternateEmails: contact.alternateEmails,
				status: contact.status,
				tags: contact.tags,
				pocs: contact.pocs,
				createdAt: contact.createdAt,
				organizationName: organization.name,
			})
			.from(contact)
			.leftJoin(organization, eq(organization.id, contact.organizationId))
			.where(isNull(contact.deletedAt)),
		db
			.select({
				a: duplicateDismissal.contactA,
				b: duplicateDismissal.contactB,
			})
			.from(duplicateDismissal),
		db
			.select({
				a: sql<string>`a.id`,
				b: sql<string>`b.id`,
				similarity: sql<number>`similarity(lower(a.name), lower(b.name))`,
				sameOrganization: sql<boolean>`a.organization_id is not null and a.organization_id = b.organization_id`,
				sameUniversity: sql<boolean>`a.university_id is not null and a.university_id = b.university_id`,
			})
			.from(sql`${contact} as a`)
			.innerJoin(sql`${contact} as b`, sql`a.id < b.id`)
			.where(
				sql`a.deleted_at is null and b.deleted_at is null
					and a.name is not null and b.name is not null
					and lower(a.name) % lower(b.name)
					and similarity(lower(a.name), lower(b.name)) >= ${FUZZY_LOW}
					and similarity(lower(a.name), lower(b.name)) < 0.99`,
			),
	]);

	return groupDuplicates(
		rows,
		alike.map((p) => ({ ...p, similarity: Number(p.similarity) })),
		dismissed,
	);
}

function moveUnlessKept(
	db: Db,
	table:
		| typeof application
		| typeof campaignRecipient
		| typeof eventGuest
		| typeof link,
	key: PgColumn[],
	keepId: string,
	dropId: string,
) {
	const owner = sql.identifier(table.contactId.name);
	return db.execute(sql`
		update ${table} set ${owner} = ${keepId}
		where ${table.contactId} = ${dropId} and not exists (
			select 1 from ${table} kept
			where kept.${owner} = ${keepId}
				and ${sql.join(
					key.map((c) => sql`kept.${sql.identifier(c.name)} = ${c}`),
					sql` and `,
				)}
		)`);
}

function moveExperience(db: Db, keepId: string, dropId: string) {
	return db.execute(sql`
		update ${experience} set contact_id = ${keepId}
		where ${experience.contactId} = ${dropId} and not exists (
			select 1 from ${experience} kept
			where kept.contact_id = ${keepId}
				and kept.kind = ${experience.kind}
				and coalesce(kept.organization_id::text, lower(kept.name), '')
					= coalesce(${experience.organizationId}::text, lower(${experience.name}), '')
				and lower(coalesce(kept.title, '')) = lower(coalesce(${experience.title}, ''))
				and (
					(kept.start_on is not distinct from ${experience.startOn}
						and kept.end_on is not distinct from ${experience.endOn})
					or (${experience.cycle} is not null
						and kept.program is not distinct from ${experience.program}
						and kept.cycle = ${experience.cycle})
				)
		)`);
}

export async function mergeContacts(db: Db, keepId: string, dropIds: string[]) {
	const drops = [...new Set(dropIds)].filter((id) => id !== keepId);
	if (drops.length === 0) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Pick two." });
	}

	const rows = await db
		.select()
		.from(contact)
		.where(
			and(inArray(contact.id, [keepId, ...drops]), isNull(contact.deletedAt)),
		);
	const keep = rows.find((r) => r.id === keepId);
	const dropped = drops.flatMap((id) => rows.filter((r) => r.id === id));
	if (!keep || dropped.length !== drops.length) {
		throw new TRPCError({ code: "NOT_FOUND", message: "No such contact." });
	}
	const folded = dropped.reduce<Mergeable>(mergeFields, keep);
	const merged = {
		...folded,
		pocs: await resolvePocs(db, folded.pocs),
		updatedAt: new Date(),
	};

	await db
		.batch([
			db
				.update(contact)
				.set({ deletedAt: new Date() })
				.where(inArray(contact.id, drops)),
			db.update(contact).set(merged).where(eq(contact.id, keep.id)),
			db
				.update(interaction)
				.set({ contactId: keep.id })
				.where(inArray(interaction.contactId, drops)),
			...drops.flatMap((dropId) => [
				moveUnlessKept(
					db,
					application,
					[application.program, application.cycle],
					keep.id,
					dropId,
				),
				moveUnlessKept(
					db,
					campaignRecipient,
					[campaignRecipient.campaignId],
					keep.id,
					dropId,
				),
				moveUnlessKept(db, link, [link.postId], keep.id, dropId),
				moveUnlessKept(db, eventGuest, [eventGuest.eventId], keep.id, dropId),
				moveExperience(db, keep.id, dropId),
			]),
		])
		.catch(rethrowIdentityTaken);

	return { keep, merged, dropped };
}
