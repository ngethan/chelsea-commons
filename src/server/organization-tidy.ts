import type { Db } from "@/db";
import { contact, experience, organization } from "@/db/schema";
import {
	keyIndex,
	namesNothing,
	organizationKey,
	withAliases,
} from "@/lib/organization-key";
import {
	ENTRY_KIND,
	ORGANIZATION_KINDS,
	type OrganizationKind,
} from "@/lib/organization-kind";
import {
	type SQL,
	and,
	countDistinct,
	eq,
	inArray,
	isNotNull,
	isNull,
	sql,
} from "drizzle-orm";
import { z } from "zod";
import { classifyNames } from "./classify-names";
import { NO_LOGO } from "./logos";

const uuid = z.uuid();
const name = z.string().trim().min(1).max(200);

export const tidyGroup = z.object({
	name,
	domain: z.string().max(253).nullable(),
	keepId: uuid.nullable(),
	mergeIds: z.array(uuid).max(500),
	renamedFrom: z.string().max(500).nullable(),
	fillsDomain: z.boolean(),
	members: z.array(z.string().max(500)).max(500),
	texts: z.array(z.string().max(2000)).max(2000),
});

export const tidyPlan = z.object({
	kind: z.enum(ORGANIZATION_KINDS),
	groups: z.array(tidyGroup).max(5000),
	remove: z.array(z.object({ id: uuid, name: z.string().max(500) })).max(5000),
	unchecked: z.number().int(),
});

export type TidyGroup = z.infer<typeof tidyGroup>;
export type TidyPlan = z.infer<typeof tidyPlan>;

type Row = {
	id: string;
	name: string;
	domain: string | null;
	notes: string | null;
	aliases: string[];
	createdAt: Date;
	contacts: number;
};

export async function planTidy(
	db: Db,
	kind: OrganizationKind,
): Promise<TidyPlan> {
	const entryKind = ENTRY_KIND[kind];
	const rows: Row[] = await db
		.select({
			id: organization.id,
			name: organization.name,
			domain: organization.domain,
			notes: organization.notes,
			aliases: organization.aliases,
			createdAt: organization.createdAt,
			contacts: countDistinct(contact.id),
		})
		.from(organization)
		.leftJoin(experience, eq(experience.organizationId, organization.id))
		.leftJoin(
			contact,
			and(eq(contact.id, experience.contactId), isNull(contact.deletedAt)),
		)
		.where(eq(organization.kind, kind))
		.groupBy(organization.id)
		.orderBy(organization.createdAt);

	const unlinked = (
		await db
			.selectDistinct({ text: experience.name })
			.from(experience)
			.innerJoin(contact, eq(contact.id, experience.contactId))
			.where(
				and(
					isNull(contact.deletedAt),
					eq(experience.kind, entryKind),
					isNull(experience.organizationId),
					isNotNull(experience.name),
				),
			)
	).flatMap((r) => (r.text?.trim() && !namesNothing(r.text) ? [r.text] : []));

	const index = keyIndex(rows);
	const textsFor = new Map<string, string[]>();
	const askTexts: string[] = [];
	for (const text of unlinked) {
		const id = index.get(organizationKey(text));
		if (id) textsFor.set(id, [...(textsFor.get(id) ?? []), text]);
		else askTexts.push(text);
	}

	const byKey = new Map<string, Row[]>();
	for (const row of rows) {
		const key = organizationKey(row.name);
		byKey.set(key, [...(byKey.get(key) ?? []), row]);
	}
	const askNames = [...byKey.values()].map((same) => same[0].name);
	const asked = [...new Set([...askNames, ...askTexts])];
	const answers = await classifyNames(kind, asked, askNames);
	const unchecked = asked.filter((text) => !answers.has(text)).length;

	type Building = {
		names: Map<string, number>;
		domains: Map<string, number>;
		rows: Row[];
		texts: string[];
	};
	const groups = new Map<string, Building>();
	const groupOf = (canonical: string) => {
		const key = organizationKey(canonical);
		const group: Building = groups.get(key) ?? {
			names: new Map(),
			domains: new Map(),
			rows: [],
			texts: [],
		};
		groups.set(key, group);
		return group;
	};
	const vote = (map: Map<string, number>, value: string | null) => {
		if (value) map.set(value, (map.get(value) ?? 0) + 1);
	};
	const remove: TidyPlan["remove"] = [];

	for (const same of byKey.values()) {
		const answer = answers.get(same[0].name);
		const first = answer ? answer[0] : { name: same[0].name, domain: null };
		if (!first || !organizationKey(first.name)) {
			for (const row of same)
				if (!row.notes?.trim()) remove.push({ id: row.id, name: row.name });
			continue;
		}
		const group = groupOf(first.name);
		vote(group.names, first.name);
		vote(group.domains, first.domain);
		for (const row of same) {
			group.rows.push(row);
			group.texts.push(...(textsFor.get(row.id) ?? []));
		}
	}
	for (const text of askTexts) {
		const first = answers.get(text)?.[0];
		if (!first || !organizationKey(first.name)) continue;
		const group = groupOf(first.name);
		vote(group.names, first.name);
		vote(group.domains, first.domain);
		group.texts.push(text);
	}

	const top = (map: Map<string, number>) =>
		[...map].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

	const planned: TidyGroup[] = [];
	for (const group of groups.values()) {
		const keep = [...group.rows].sort(
			(a, b) =>
				b.contacts - a.contacts ||
				a.createdAt.getTime() - b.createdAt.getTime(),
		)[0];
		const canonical = top(group.names) ?? keep?.name ?? "";
		const domain =
			keep?.domain ??
			group.rows.find((r) => r.domain)?.domain ??
			top(group.domains);
		const mergeIds = group.rows.filter((r) => r !== keep).map((r) => r.id);
		const changes =
			!keep ||
			mergeIds.length > 0 ||
			keep.name !== canonical ||
			group.texts.length > 0 ||
			(!keep.domain && Boolean(domain));
		if (!changes) continue;
		planned.push({
			name: canonical,
			domain,
			keepId: keep?.id ?? null,
			renamedFrom: keep && keep.name !== canonical ? keep.name : null,
			fillsDomain: !keep?.domain && Boolean(domain),
			mergeIds,
			members: group.rows.map((r) => r.name),
			texts: group.texts,
		});
	}
	planned.sort(
		(a, b) =>
			b.mergeIds.length - a.mergeIds.length || a.name.localeCompare(b.name),
	);

	return { kind, groups: planned, remove, unchecked };
}

export type TidyResult = {
	merged: number;
	renamed: number;
	created: number;
	linked: number;
	removed: number;
	domains: number;
	touched: string[];
};

export async function applyTidy(db: Db, plan: TidyPlan): Promise<TidyResult> {
	const { kind } = plan;
	const entryKind = ENTRY_KIND[kind];
	const result: TidyResult = {
		merged: 0,
		renamed: 0,
		created: 0,
		linked: 0,
		removed: 0,
		domains: 0,
		touched: [],
	};
	const ids = plan.groups.flatMap((g) => [
		...(g.keepId ? [g.keepId] : []),
		...g.mergeIds,
	]);
	const current = ids.length
		? await db
				.select()
				.from(organization)
				.where(and(inArray(organization.id, ids), eq(organization.kind, kind)))
		: [];
	const byId = new Map(current.map((r) => [r.id, r]));

	for (const group of plan.groups) {
		const members = [group.keepId, ...group.mergeIds].flatMap((id) => {
			const row = id ? byId.get(id) : undefined;
			return row ? [row] : [];
		});
		const linkTexts = (id: string) =>
			db
				.update(experience)
				.set({ organizationId: id, updatedAt: new Date() })
				.where(
					and(
						eq(experience.kind, entryKind),
						isNull(experience.organizationId),
						inArray(experience.name, group.texts),
					),
				)
				.returning({ id: experience.contactId });

		if (members.length === 0) {
			if (group.keepId || group.texts.length === 0) continue;
			const id = crypto.randomUUID();
			const [, linked] = await db.batch([
				db.insert(organization).values({
					id,
					kind,
					name: group.name,
					domain: group.domain,
					aliases: withAliases({ name: group.name, aliases: [] }, group.texts),
				}),
				linkTexts(id),
			]);
			result.created++;
			result.linked += linked.length;
			result.touched.push(id);
			continue;
		}

		const [keep, ...drops] = members;
		const notes = [
			...new Set(members.map((m) => m.notes?.trim()).filter(Boolean)),
		].join("\n\n");
		const domain =
			keep.domain ?? drops.find((d) => d.domain)?.domain ?? group.domain;
		const aliases = withAliases({ name: group.name, aliases: keep.aliases }, [
			...members.map((m) => m.name),
			...drops.flatMap((d) => d.aliases),
			...group.texts,
		]);
		const dropIds = drops.map((d) => d.id);
		const [, , , linked] = await db.batch([
			db
				.update(experience)
				.set({ organizationId: keep.id, updatedAt: new Date() })
				.where(inArray(experience.organizationId, dropIds)),
			db
				.update(organization)
				.set({
					name: group.name,
					domain,
					notes: notes || null,
					aliases,
					...(domain !== keep.domain ? NO_LOGO : {}),
					updatedAt: new Date(),
				})
				.where(eq(organization.id, keep.id)),
			db.delete(organization).where(inArray(organization.id, dropIds)),
			linkTexts(keep.id),
		]);
		result.merged += dropIds.length;
		if (keep.name !== group.name) result.renamed++;
		if (!keep.domain && domain) result.domains++;
		result.linked += linked.length;
		result.touched.push(keep.id);
	}

	const removeIds = plan.remove.map((r) => r.id);
	if (removeIds.length) {
		const removable = and(
			inArray(organization.id, removeIds),
			eq(organization.kind, kind),
			sql`coalesce(trim(${organization.notes}), '') = ''`,
		);
		const [, gone] = await db.batch(removeStatements(db, removable));
		result.removed = gone.length;
	}
	return result;
}

export function removeStatements(db: Db, which: SQL | undefined) {
	return [
		db.execute(sql`
			update ${experience} set name = coalesce(${experience.name}, ${organization.name})
			from ${organization}
			where ${organization.id} = ${experience.organizationId} and ${which}
		`),
		db.delete(organization).where(which).returning({ id: organization.id }),
	] as const;
}
