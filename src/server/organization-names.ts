import type { Db, Write } from "@/db";
import { organization } from "@/db/schema";
import type { ExperienceInput } from "@/lib/experience";
import {
	keyIndex,
	namesNothing,
	organizationKey,
} from "@/lib/organization-key";
import {
	ENTRY_KIND,
	KIND_OF_ENTRY,
	type OrganizationKind,
} from "@/lib/organization-kind";
import { fillLogos } from "@/server/logos";
import { indexOrganizations, reindexQuietly } from "@/server/search";
import { and, eq, isNull, sql } from "drizzle-orm";
import { type Classified, classifyNames } from "./classify-names";
import { logActivity } from "./trpc/activity";

export type Named =
	| { id: string; name: string; isNew: false }
	| { id: string; name: string; isNew: true; domain: string | null };

export type Resolution = {
	names: Map<string, Named[]>;
	unanswered: Set<string>;
	spellings: Map<string, string[]>;
	pages: Map<string, string>;
};

export async function resolveNames(
	db: Db,
	kind: OrganizationKind,
	texts: Array<string | null | undefined>,
	{ ask = true, pages = new Map<string, string>() } = {},
): Promise<Resolution> {
	const names = new Map<string, Named[]>();
	const spellings = new Map<string, string[]>();
	const wanted = [
		...new Set(texts.map((t) => t?.trim() ?? "").filter(Boolean)),
	];
	const unanswered = new Set<string>();
	const unpaged = new Map(pages);
	if (wanted.length === 0)
		return { names, unanswered, spellings, pages: unpaged };

	const rows = await db
		.select({
			id: organization.id,
			name: organization.name,
			aliases: organization.aliases,
			page: organization.linkedinUrl,
		})
		.from(organization)
		.where(eq(organization.kind, kind))
		.orderBy(organization.createdAt);
	const index = keyIndex(rows);
	const byId = new Map(rows.map((r) => [r.id, r]));
	const atPage = new Map<string, string>();
	for (const r of rows)
		if (r.page && !atPage.has(r.page)) atPage.set(r.page, r.id);
	const known = (id: string): Named => ({
		id,
		name: byId.get(id)?.name ?? "",
		isNew: false,
	});
	const onFile = (key: string, page?: string): Named | null => {
		const row = byId.get(index.get(key) ?? "");
		if (!row || (page && row.page && row.page !== page)) return null;
		return known(row.id);
	};

	const asked: string[] = [];
	for (const text of wanted) {
		const page = pages.get(text);
		const hit = page && atPage.get(page);
		if (hit) {
			unpaged.delete(text);
			names.set(text, [known(hit)]);
		} else if (namesNothing(text)) names.set(text, []);
		else {
			const found = onFile(organizationKey(text), page);
			if (found) names.set(text, [found]);
			else asked.push(text);
		}
	}

	const answers = ask
		? await classifyNames(
				kind,
				asked,
				rows.map((r) => r.name),
			)
		: new Map<string, Classified>();

	const fresh = new Map<string, Named>();
	for (const text of asked) {
		const answer = answers.get(text);
		if (!answer) unanswered.add(text);
		const named = (answer ?? []).flatMap((o): Named[] => {
			const key = organizationKey(o.name);
			if (!key) return [];
			const found = onFile(key, pages.get(text));
			if (found) return [found];
			const made: Named = fresh.get(key) ?? {
				id: crypto.randomUUID(),
				name: o.name,
				domain: o.domain,
				isNew: true,
			};
			fresh.set(key, made);
			return [made];
		});
		names.set(text, named);
		const [only] = named;
		if (
			named.length === 1 &&
			organizationKey(text) !== organizationKey(only.name)
		)
			spellings.set(only.id, [...(spellings.get(only.id) ?? []), text]);
	}

	return { names, unanswered, spellings, pages: unpaged };
}

export function asWritten(resolution: Resolution): Resolution {
	const names = new Map(resolution.names);
	const made = new Map<string, Named>();
	for (const text of resolution.unanswered) {
		const key = resolution.pages.get(text) ?? organizationKey(text);
		const named: Named = made.get(key) ?? {
			id: crypto.randomUUID(),
			name: text,
			domain: null,
			isNew: true,
		};
		made.set(key, named);
		names.set(text, [named]);
	}
	return { ...resolution, names, unanswered: new Set() };
}

export type SavedNames = {
	lists: Map<string, string[]>;
	created: string[];
	writes: Write[];
};

export function saveNames(
	db: Db,
	kind: OrganizationKind,
	resolution: Resolution,
): SavedNames {
	const toMake = new Map<string, Named & { isNew: true }>();
	for (const named of resolution.names.values())
		for (const n of named) if (n.isNew) toMake.set(n.id, n);
	const spelled = [...resolution.spellings].filter(([id]) => !toMake.has(id));
	const paged = new Map<string, string>();
	for (const [text, page] of resolution.pages) {
		const named = resolution.names.get(text) ?? [];
		if (
			named.length === 1 &&
			!paged.has(named[0].id) &&
			![...paged.values()].includes(page)
		)
			paged.set(named[0].id, page);
	}

	return {
		lists: new Map(
			[...resolution.names].map(([text, named]) => [
				text,
				named.map((n) => n.id),
			]),
		),
		created: [...toMake.keys()],
		writes: [
			...(toMake.size
				? [
						db.insert(organization).values(
							[...toMake.values()].map((n) => ({
								id: n.id,
								kind,
								name: n.name,
								domain: n.domain,
								aliases: resolution.spellings.get(n.id) ?? [],
								linkedinUrl: paged.get(n.id) ?? null,
							})),
						),
					]
				: []),
			...spelled.map(([id, added]) =>
				db
					.update(organization)
					.set({
						aliases: sql`${organization.aliases} || array(select unnest(array[${sql.join(
							added.map((a) => sql`${a}`),
							sql`, `,
						)}]::text[]) except select unnest(${organization.aliases}))`,
						updatedAt: new Date(),
					})
					.where(eq(organization.id, id)),
			),
			...[...paged]
				.filter(([id]) => !toMake.has(id))
				.map(([id, page]) =>
					db
						.update(organization)
						.set({ linkedinUrl: page })
						.where(
							and(
								eq(organization.id, id),
								isNull(organization.linkedinUrl),
								sql`not exists (select 1 from "organization" "held" where "held"."kind" = ${kind} and "held"."linkedin_url" = ${page})`,
							),
						),
				),
		],
	};
}

export async function linkEntries(
	db: Db,
	entries: Array<ExperienceInput & { page?: string | null }>,
	{ written = false } = {},
): Promise<{ entries: ExperienceInput[]; created: string[]; writes: Write[] }> {
	const typed = (kind: OrganizationKind) =>
		entries.filter((e) => e.kind === ENTRY_KIND[kind] && !e.organizationId);
	const resolve = (kind: OrganizationKind) => {
		const pages = new Map<string, string>();
		for (const e of typed(kind)) {
			const text = e.name?.trim();
			if (text && e.page && !pages.has(text)) pages.set(text, e.page);
		}
		return resolveNames(
			db,
			kind,
			typed(kind).map((e) => e.name),
			{ ask: !written, pages },
		).then((r) => saveNames(db, kind, written ? asWritten(r) : r));
	};
	const [companies, universities] = await Promise.all([
		resolve("company"),
		resolve("university"),
	]);
	const saved = { company: companies, university: universities };
	return {
		entries: entries.flatMap(({ page: _page, ...e }) => {
			const ids =
				e.organizationId || !e.name
					? []
					: (saved[KIND_OF_ENTRY[e.kind]].lists.get(e.name) ?? []);
			if (ids.length === 0) return [e];
			return ids.map((organizationId) => ({
				...e,
				organizationId,
				name: ids.length === 1 ? e.name : null,
			}));
		}),
		created: [...companies.created, ...universities.created],
		writes: [...companies.writes, ...universities.writes],
	};
}

export async function recordCreated(
	db: Db,
	created: string[],
	actorUserId: string | null,
	budgetMs = 6000,
) {
	if (created.length === 0) return;
	await logActivity(
		created.map((id) => ({
			actorUserId,
			entityType: "organization" as const,
			entityId: id,
			verb: "created",
		})),
	);
	await reindexQuietly(() => indexOrganizations({ ids: created }));
	await fillLogos(db, created, { budgetMs });
}
