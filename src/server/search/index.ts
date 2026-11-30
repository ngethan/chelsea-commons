import { db } from "@/db";
import {
	contact,
	experience,
	interaction,
	organization,
	post,
	user,
} from "@/db/schema";
import type { LogoStyle, OrganizationKind } from "@/lib/organization-kind";
import { type PostDoc, docText } from "@/lib/post-doc";
import { SEGMENT_LABEL, type Segment } from "@/lib/segment";
import { type ContactStatus, STATUS_LABEL } from "@/lib/status";
import { peopleAt } from "@/server/experience";
import {
	and,
	asc,
	count,
	desc,
	eq,
	ilike,
	inArray,
	isNotNull,
	isNull,
	or,
	sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { EmbeddingsUnavailable, embed, embeddingsConfigured } from "./embed";

export type SearchKind = "contact" | "organization" | "post";

type Hit = {
	id: string;
	title: string;
	subtitle: string | null;
	match: "text" | "semantic";
	similarity: number | null;
};

export type SearchHit =
	| (Hit & { kind: "contact"; status: ContactStatus; image: string | null })
	| (Hit & {
			kind: "organization";
			organizationKind: OrganizationKind;
			logoUrl: string | null;
			logoStyle: LogoStyle | null;
	  })
	| (Hit & { kind: "post" });

function line(label: string, value: string | null | undefined) {
	const text = value?.trim();
	return text ? `${label}: ${text}` : null;
}

function documentForContact(row: {
	name: string | null;
	email: string | null;
	title: string | null;
	phone: string | null;
	status: ContactStatus;
	segment: Segment;
	university: string | null;
	linkedinUrl: string | null;
	tags: string[];
	pocs: string[];
	notes: string | null;
	organizationName: string | null;
	interactions: Array<{
		occurredAt: Date;
		topic: string | null;
		summary: string;
	}>;
}) {
	return [
		line("Person", row.name),
		line("Email", row.email),
		line("Title", row.title),
		line("Organization", row.organizationName),
		line("Status", STATUS_LABEL[row.status]),
		line("Segment", SEGMENT_LABEL[row.segment]),
		line("University", row.university),
		line("LinkedIn", row.linkedinUrl),
		line("Tags", row.tags.join(", ")),
		line("Point of contact", row.pocs.join(", ")),
		line("Phone", row.phone),
		line("Notes", row.notes),
		...row.interactions.map((i) =>
			line(
				`Log ${i.occurredAt.toISOString().slice(0, 10)}`,
				i.topic ? `${i.topic}: ${i.summary}` : i.summary,
			),
		),
	]
		.filter(Boolean)
		.join("\n");
}

const LOGGED_IN_DOCUMENT = 8;

function documentForOrganization(row: {
	name: string;
	domain: string | null;
	notes: string | null;
	members: string[];
}) {
	return [
		line("Organization", row.name),
		line("Domain", row.domain),
		line("People", row.members.join(", ")),
		line("Notes", row.notes),
	]
		.filter(Boolean)
		.join("\n");
}

function documentForPost(row: {
	name: string;
	slug: string;
	description: string | null;
	doc: PostDoc;
}) {
	const body = docText(row.doc).replace(/\s+/g, " ").trim().slice(0, 2000);

	return [
		line("Title", row.name),
		line("Slug", row.slug),
		line("Description", row.description),
		line("Body", body),
	]
		.filter(Boolean)
		.join("\n");
}

const BATCH = 64;

type Pending = { id: string; document: string };

async function apply(
	table: typeof contact | typeof organization | typeof post,
	pending: Pending[],
) {
	let indexed = 0;
	for (let i = 0; i < pending.length; i += BATCH) {
		const slice = pending.slice(i, i + BATCH);
		const vectors = await embed(slice.map((p) => p.document));
		for (let j = 0; j < slice.length; j++) {
			await db()
				.update(table)
				.set({ embedding: vectors[j], embeddingText: slice[j].document })
				.where(eq(table.id, slice[j].id));
			indexed += 1;
		}
	}
	return indexed;
}

type IndexOptions = {
	ids?: string[];
	force?: boolean;
};

export async function indexContacts({ ids, force }: IndexOptions = {}) {
	const rows = await db()
		.select({
			id: contact.id,
			name: contact.name,
			email: contact.email,
			title: contact.title,
			phone: contact.phone,
			status: contact.status,
			segment: contact.segment,
			university: contact.university,
			linkedinUrl: contact.linkedinUrl,
			tags: contact.tags,
			pocs: contact.pocs,
			notes: contact.notes,
			embeddingText: contact.embeddingText,
			organizationName: organization.name,
		})
		.from(contact)
		.leftJoin(organization, eq(organization.id, contact.organizationId))
		.where(
			and(
				isNull(contact.deletedAt),
				ids ? inArray(contact.id, ids) : undefined,
			),
		);

	if (rows.length === 0) return { indexed: 0, skipped: 0 };

	const logged = await db()
		.select({
			contactId: interaction.contactId,
			occurredAt: interaction.occurredAt,
			topic: interaction.topic,
			summary: interaction.summary,
		})
		.from(interaction)
		.where(
			inArray(
				interaction.contactId,
				rows.map((r) => r.id),
			),
		)
		.orderBy(desc(interaction.occurredAt));
	const byContact = new Map<string, typeof logged>();
	for (const entry of logged) {
		const list = byContact.get(entry.contactId) ?? [];
		if (list.length < LOGGED_IN_DOCUMENT) list.push(entry);
		byContact.set(entry.contactId, list);
	}

	const names = new Map(
		(await db().select({ id: user.id, name: user.name }).from(user)).map(
			(u) => [u.id, u.name],
		),
	);

	const pending = rows
		.map((row) => ({
			id: row.id,
			document: documentForContact({
				...row,
				pocs: row.pocs.map((p) => names.get(p) ?? p),
				interactions: byContact.get(row.id) ?? [],
			}),
		}))
		.filter((p, i) => force || p.document !== rows[i].embeddingText);

	return {
		indexed: await apply(contact, pending),
		skipped: rows.length - pending.length,
	};
}

export async function indexOrganizations({ ids, force }: IndexOptions = {}) {
	const rows = await db()
		.select({
			id: organization.id,
			name: organization.name,
			domain: organization.domain,
			notes: organization.notes,
			embeddingText: organization.embeddingText,
		})
		.from(organization)
		.where(ids ? inArray(organization.id, ids) : undefined);

	if (rows.length === 0) return { indexed: 0, skipped: 0 };

	const members = await peopleAt(
		db(),
		rows.map((r) => r.id),
	);

	const byOrg = new Map<string, string[]>();
	for (const m of members) {
		if (!m.organizationId) continue;
		const list = byOrg.get(m.organizationId) ?? [];
		list.push(m.name || m.email || "Unnamed");
		byOrg.set(m.organizationId, list);
	}

	const pending = rows
		.map((row) => ({
			id: row.id,
			document: documentForOrganization({
				...row,
				members: byOrg.get(row.id) ?? [],
			}),
		}))
		.filter((p, i) => force || p.document !== rows[i].embeddingText);

	return {
		indexed: await apply(organization, pending),
		skipped: rows.length - pending.length,
	};
}

export async function indexPeople(
	ids: string[],
	formerly: Array<string | null> = [],
) {
	if (ids.length === 0) return;
	await indexContacts({ ids });
	const now = await db()
		.selectDistinct({ organizationId: experience.organizationId })
		.from(experience)
		.where(inArray(experience.contactId, ids));
	const organizations = [
		...new Set(
			[...now.map((r) => r.organizationId), ...formerly].filter(
				(v): v is string => Boolean(v),
			),
		),
	];
	if (organizations.length) await indexOrganizations({ ids: organizations });
}

export async function indexPosts({ ids, force }: IndexOptions = {}) {
	const rows = await db()
		.select({
			id: post.id,
			name: post.name,
			slug: post.slug,
			description: post.description,
			doc: post.doc,
			embeddingText: post.embeddingText,
		})
		.from(post)
		.where(ids ? inArray(post.id, ids) : undefined);

	const pending = rows
		.map((row) => ({ id: row.id, document: documentForPost(row) }))
		.filter((p, i) => force || p.document !== rows[i].embeddingText);

	return {
		indexed: await apply(post, pending),
		skipped: rows.length - pending.length,
	};
}

export async function indexAll(options: { force?: boolean } = {}) {
	const [contacts, organizations, posts] = [
		await indexContacts(options),
		await indexOrganizations(options),
		await indexPosts(options),
	];
	return { contacts, organizations, posts };
}

export async function reindexQuietly(run: () => Promise<unknown>) {
	try {
		await run();
	} catch (err) {
		if (err instanceof EmbeddingsUnavailable) return;
		console.error("[search] indexing failed", err);
	}
}

export async function indexStatus() {
	const [[contacts], [organizations], [posts]] = await Promise.all([
		db()
			.select({
				total: count(),
				embedded: count(contact.embedding),
			})
			.from(contact)
			.where(isNull(contact.deletedAt)),
		db()
			.select({
				total: count(),
				embedded: count(organization.embedding),
			})
			.from(organization),
		db()
			.select({ total: count(), embedded: count(post.embedding) })
			.from(post),
	]);

	return {
		configured: embeddingsConfigured(),
		contacts,
		organizations,
		posts,
	};
}

const MIN_SIMILARITY = 0.3;

function vectorParam(vec: number[]) {
	return sql`${JSON.stringify(vec)}::vector`;
}

function similarityTo(column: AnyPgColumn, vec: number[]) {
	return sql<number>`1 - (${column} <=> ${vectorParam(vec)})`;
}

function toHits(
	match: SearchHit["match"],
	people: Array<{
		id: string;
		name: string | null;
		email: string | null;
		image: string | null;
		status: ContactStatus;
		organizationName: string | null;
		similarity?: unknown;
	}>,
	orgs: Array<{
		id: string;
		name: string;
		domain: string | null;
		kind: OrganizationKind;
		logoUrl: string | null;
		logoStyle: LogoStyle | null;
		similarity?: unknown;
	}>,
	posts: Array<{
		id: string;
		title: string;
		slug: string;
		similarity?: unknown;
	}>,
): SearchHit[] {
	const similarity = (r: { similarity?: unknown }) =>
		r.similarity === undefined ? null : Number(r.similarity);
	return [
		...people.map((r) => ({
			kind: "contact" as const,
			id: r.id,
			title: r.name || r.email || "Unnamed",
			subtitle: r.name ? (r.email ?? r.organizationName) : r.organizationName,
			image: r.image,
			status: r.status,
			match,
			similarity: similarity(r),
		})),
		...orgs.map((r) => ({
			kind: "organization" as const,
			id: r.id,
			title: r.name,
			subtitle: r.domain,
			logoUrl: r.logoUrl,
			logoStyle: r.logoStyle,
			organizationKind: r.kind,
			match,
			similarity: similarity(r),
		})),
		...posts.map((r) => ({
			kind: "post" as const,
			id: r.id,
			title: r.title,
			subtitle: r.slug,
			match,
			similarity: similarity(r),
		})),
	];
}

async function textSearch(q: string, limit: number) {
	const needle = `%${q}%`;

	const [people, orgs, sent] = await Promise.all([
		db()
			.select({
				id: contact.id,
				name: contact.name,
				email: contact.email,
				image: contact.image,
				status: contact.status,
				organizationName: organization.name,
			})
			.from(contact)
			.leftJoin(organization, eq(organization.id, contact.organizationId))
			.where(
				and(
					isNull(contact.deletedAt),
					or(
						ilike(contact.name, needle),
						ilike(contact.email, needle),
						ilike(contact.title, needle),
						ilike(organization.name, needle),
						sql`array_to_string(${contact.tags}, ' ') ilike ${needle}`,
						sql`array_to_string(${contact.pocs}, ' ') ilike ${needle}`,
						sql`exists (select 1 from ${user} where ${user.id} = any(${contact.pocs}) and ${user.name} ilike ${needle})`,
					),
				),
			)
			.orderBy(sql`lower(coalesce(${contact.name}, ${contact.email}))`)
			.limit(limit),
		db()
			.select({
				id: organization.id,
				name: organization.name,
				domain: organization.domain,
				kind: organization.kind,
				logoUrl: organization.logoUrl,
				logoStyle: organization.logoStyle,
			})
			.from(organization)
			.where(
				or(
					ilike(organization.name, needle),
					ilike(organization.domain, needle),
				),
			)
			.orderBy(asc(organization.name))
			.limit(limit),
		db()
			.select({ id: post.id, title: post.name, slug: post.slug })
			.from(post)
			.where(or(ilike(post.name, needle), ilike(post.slug, needle)))
			.orderBy(desc(post.updatedAt))
			.limit(limit),
	]);

	return toHits("text", people, orgs, sent);
}

async function semanticSearch(vec: number[], limit: number) {
	const [people, orgs, sent] = await Promise.all([
		db()
			.select({
				id: contact.id,
				name: contact.name,
				email: contact.email,
				image: contact.image,
				status: contact.status,
				organizationName: organization.name,
				similarity: similarityTo(contact.embedding, vec),
			})
			.from(contact)
			.leftJoin(organization, eq(organization.id, contact.organizationId))
			.where(and(isNull(contact.deletedAt), isNotNull(contact.embedding)))
			.orderBy(sql`${contact.embedding} <=> ${vectorParam(vec)}`)
			.limit(limit),
		db()
			.select({
				id: organization.id,
				name: organization.name,
				domain: organization.domain,
				kind: organization.kind,
				logoUrl: organization.logoUrl,
				logoStyle: organization.logoStyle,
				similarity: similarityTo(organization.embedding, vec),
			})
			.from(organization)
			.where(isNotNull(organization.embedding))
			.orderBy(sql`${organization.embedding} <=> ${vectorParam(vec)}`)
			.limit(limit),
		db()
			.select({
				id: post.id,
				title: post.name,
				slug: post.slug,
				similarity: similarityTo(post.embedding, vec),
			})
			.from(post)
			.where(isNotNull(post.embedding))
			.orderBy(sql`${post.embedding} <=> ${vectorParam(vec)}`)
			.limit(limit),
	]);

	return toHits("semantic", people, orgs, sent).filter(
		(h) => (h.similarity ?? 0) >= MIN_SIMILARITY,
	);
}

export async function search(q: string, limit = 8) {
	const query = q.trim();
	if (!query) return { semantic: false, hits: [] as SearchHit[] };

	const text = await textSearch(query, limit);

	if (query.length < 3 || !embeddingsConfigured()) {
		return { semantic: false, hits: text };
	}

	let semantic: SearchHit[] = [];
	try {
		const [vec] = await embed([query]);
		semantic = await semanticSearch(vec, limit);
	} catch (err) {
		console.error("[search] semantic pass failed", err);
		return { semantic: false, hits: text };
	}

	const seen = new Set(text.map((h) => `${h.kind}:${h.id}`));
	const extra = semantic
		.filter((h) => !seen.has(`${h.kind}:${h.id}`))
		.sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0));

	return { semantic: true, hits: [...text, ...extra] };
}
