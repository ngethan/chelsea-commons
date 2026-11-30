import { type Db, type Write, runWrites } from "@/db";
import { application, contact, experience } from "@/db/schema";
import {
	type ImportRow,
	applicationChange,
	fillEmpty,
	latestBy,
	latestByEmail,
} from "@/lib/application-import";
import { cycleDates } from "@/lib/experience";
import {
	type Decision,
	type ImportSummary,
	type OnFile,
	type PlannedEntry,
	decide,
	entriesOf,
	namesSummary,
} from "@/lib/import-plan";
import { linkedinProfile, linkedinValue } from "@/lib/linkedin";
import { incomingPhone, phonePair, phonePatch } from "@/lib/phone";
import {
	holdsIdentity,
	identify,
	ownersByAddress,
	ownersByLinkedin,
} from "@/server/contacts-by-address";
import {
	recordCreated,
	resolveNames,
	saveNames,
} from "@/server/organization-names";
import { indexPeople, reindexQuietly } from "@/server/search";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { canonicalLabels } from "./applications";
import { logActivity } from "./trpc/activity";

export type ImportInput = {
	program: string;
	cycle: string;
	last: boolean;
	rows: ImportRow[];
};

const identityColumns = {
	id: contact.id,
	email: contact.email,
	alternateEmails: contact.alternateEmails,
	linkedinUrl: contact.linkedinUrl,
	createdAt: contact.createdAt,
};

export async function planImport(db: Db, input: ImportInput) {
	const { program, cycle } = await canonicalLabels(db, input);
	const rows = latestByEmail(input.rows).kept;

	const found = await db
		.select({
			...identityColumns,
			name: contact.name,
			phone: contact.phone,
			phoneUnverified: contact.phoneUnverified,
		})
		.from(contact)
		.where(
			holdsIdentity({
				addresses: rows.map((r) => r.email),
				linkedin: rows.map((r) => r.linkedinUrl),
			}),
		);
	const owners = ownersByAddress(found);
	const profiles = ownersByLinkedin(found);

	const identified = rows.map((row) => {
		const who = identify(row, owners, profiles);
		const profile = linkedinProfile(row.linkedinUrl);
		return {
			...who,
			row,
			submittedAt: row.submittedAt,
			person: who.owner?.id ?? (profile ? `in:${profile}` : `at:${row.email}`),
		};
	});
	const { kept, dropped } = latestBy(identified, (i) => i.person);
	const alsoAt = new Map<string, string[]>();
	for (const d of dropped)
		alsoAt.set(d.person, [...(alsoAt.get(d.person) ?? []), d.row.email]);

	const prior = found.length
		? await db
				.select({
					contactId: application.contactId,
					answers: application.answers,
					submittedAt: application.submittedAt,
				})
				.from(application)
				.where(
					and(
						eq(application.program, program),
						eq(application.cycle, cycle),
						inArray(
							application.contactId,
							found.map((f) => f.id),
						),
					),
				)
		: [];
	const priorBy = new Map(prior.map((p) => [p.contactId, p]));

	const onFile: OnFile[] = found.length
		? await db
				.select({
					id: experience.id,
					contactId: experience.contactId,
					kind: experience.kind,
					organizationId: experience.organizationId,
					name: experience.name,
					title: experience.title,
					startOn: experience.startOn,
					endOn: experience.endOn,
					program: experience.program,
					cycle: experience.cycle,
				})
				.from(experience)
				.where(
					inArray(
						experience.contactId,
						found.map((f) => f.id),
					),
				)
		: [];

	const companyCells = kept.map((k) => k.row.organization);
	const universityCells = kept.map((k) => k.row.university);
	const [companies, universities] = await Promise.all([
		resolveNames(db, "company", companyCells),
		resolveNames(db, "university", universityCells),
	]);
	const dates = cycleDates(cycle);

	const people = kept.map((k) => {
		const { row, owner } = k;
		const phone = incomingPhone(row.phone);
		const linkedinUrl = linkedinValue(row.linkedinUrl);
		const planned = [
			...entriesOf("work", row.organization, row.title, companies, dates),
			...entriesOf("education", row.university, null, universities, null),
		];
		const mine = owner ? onFile.filter((e) => e.contactId === owner.id) : [];
		const decided = planned.map((entry) => ({
			entry,
			does: decide(entry, mine, { program, cycle }),
		}));
		const addresses = [
			...(k.via === "linkedin" ? [row.email] : []),
			...(alsoAt.get(k.person) ?? []),
		];
		if (!owner)
			return {
				...k,
				phone,
				fresh: {
					name: row.name,
					email: row.email,
					alternateEmails: alsoAt.get(k.person) ?? [],
					...phonePair(phone),
					linkedinUrl,
				},
				patch: null,
				decided,
			};
		const held = new Set(
			[owner.email, ...owner.alternateEmails].flatMap((a) =>
				a ? [a.toLowerCase()] : [],
			),
		);
		const newAddresses = [...new Set(addresses)].filter((a) => !held.has(a));
		const patch = {
			...fillEmpty(owner, {
				name: row.name,
				linkedinUrl: k.conflict ? null : linkedinUrl,
			}),
			...phonePatch(owner, phone),
			...(newAddresses.length
				? { alternateEmails: [...owner.alternateEmails, ...newAddresses] }
				: {}),
		};
		return { ...k, phone, fresh: null, patch, decided };
	});

	const changes = kept.map((k) =>
		applicationChange(k.owner ? priorBy.get(k.owner.id) : undefined, k.row),
	);
	const decisions = people.flatMap((p) => p.decided.map((d) => d.does));
	const counted = (what: Decision["do"]) =>
		decisions.filter((d) => d?.do === what).length;
	const summary: ImportSummary = {
		created: people.filter((p) => p.fresh).length,
		matched: people.filter((p) => p.owner).length,
		byLinkedin: people.filter((p) => p.via === "linkedin").length,
		conflicts: people.filter((p) => p.conflict).length,
		repeats: dropped.filter((d) => d.person.startsWith("in:") || d.owner)
			.length,
		applications: {
			new: changes.filter((c) => c === "new").length,
			updated: changes.filter((c) => c === "updated").length,
			unchanged: changes.filter((c) => c === "unchanged").length,
		},
		experiences: {
			added: counted("add"),
			dated: counted("date"),
			linked: counted("link"),
		},
		companies: namesSummary(companies, companyCells),
		universities: namesSummary(universities, universityCells),
		filled: people.filter((p) => p.patch && Object.keys(p.patch).length > 0)
			.length,
		phones: people.flatMap(({ row, phone }) =>
			phone.typed && !phone.e164 ? [{ row: row.row, value: phone.typed }] : [],
		),
	};

	return {
		summary,
		program,
		cycle,
		last: input.last,
		people,
		companies,
		universities,
		applications: kept
			.filter((_, i) => changes[i] !== "unchanged")
			.map((k) => ({ ...k.row, contactId: k.owner?.id ?? null })),
	};
}

export type ImportPlan = Awaited<ReturnType<typeof planImport>>;

export async function applyPlan(
	db: Db,
	plan: ImportPlan,
	actorUserId: string,
): Promise<ImportSummary> {
	const { program, cycle, people } = plan;
	const companies = saveNames(db, "company", plan.companies);
	const universities = saveNames(db, "university", plan.universities);

	const contactIds = new Map<string, string>();
	for (const p of people) if (p.owner) contactIds.set(p.row.email, p.owner.id);
	const fresh = people.flatMap((p) => (p.fresh ? [p.fresh] : []));
	if (fresh.length) {
		const inserted = await db
			.insert(contact)
			.values(fresh.map((f) => ({ ...f, segment: "student" as const })))
			.onConflictDoNothing()
			.returning({ id: contact.id, email: contact.email });
		for (const row of inserted)
			if (row.email) contactIds.set(row.email, row.id);
		const raced = fresh.filter((f) => !contactIds.has(f.email));
		if (raced.length) {
			const holders = await db
				.select(identityColumns)
				.from(contact)
				.where(
					holdsIdentity({
						addresses: raced.map((f) => f.email),
						linkedin: raced.map((f) => f.linkedinUrl),
					}),
				);
			const byAddress = ownersByAddress(holders);
			const byProfile = ownersByLinkedin(holders);
			for (const f of raced) {
				const { owner } = identify(f, byAddress, byProfile);
				if (owner) contactIds.set(f.email, owner.id);
			}
		}
	}

	const now = Date.now();
	const entryWrite = (
		contactId: string,
		entry: PlannedEntry,
		does: Decision,
	): Write => {
		switch (does.do) {
			case "date":
				return db
					.update(experience)
					.set({
						startOn: entry.startOn,
						endOn: entry.endOn,
						program,
						cycle,
						updatedAt: new Date(),
					})
					.where(
						and(
							eq(experience.id, does.id),
							isNull(experience.cycle),
							isNull(experience.startOn),
							isNull(experience.endOn),
						),
					);
			case "link":
				return db
					.update(experience)
					.set({
						organizationId: entry.organizationId,
						name: entry.name,
						updatedAt: new Date(),
					})
					.where(
						and(eq(experience.id, does.id), isNull(experience.organizationId)),
					);
			case "add":
				return db
					.insert(experience)
					.values({
						contactId,
						kind: entry.kind,
						organizationId: entry.organizationId,
						name: entry.name,
						title: entry.title,
						startOn: entry.startOn,
						endOn: entry.endOn,
						program,
						cycle,
						createdAt: new Date(entry.incoming ? now : now - 1000),
					})
					.onConflictDoNothing();
		}
	};

	const patched = people.flatMap((p) =>
		p.owner && p.patch && Object.keys(p.patch).length
			? [{ id: p.owner.id, patch: p.patch }]
			: [],
	);
	const entryWrites = people.flatMap((p) => {
		const contactId = contactIds.get(p.row.email);
		if (!contactId) return [];
		return p.decided.flatMap(({ entry, does }) =>
			does ? [{ contactId, write: entryWrite(contactId, entry, does) }] : [],
		);
	});
	const values = plan.applications.flatMap((row) => {
		const contactId = row.contactId ?? contactIds.get(row.email);
		return contactId
			? [
					{
						contactId,
						program,
						cycle,
						answers: row.answers,
						submittedAt: row.submittedAt,
					},
				]
			: [];
	});

	await runWrites(db, [
		...companies.writes,
		...universities.writes,
		...patched.map(({ id, patch }) =>
			db
				.update(contact)
				.set({ ...patch, updatedAt: new Date() })
				.where(and(eq(contact.id, id), isNull(contact.deletedAt))),
		),
		...entryWrites.map((e) => e.write),
		...(values.length
			? [
					db
						.insert(application)
						.values(values)
						.onConflictDoUpdate({
							target: [
								application.contactId,
								application.program,
								application.cycle,
							],
							set: {
								answers: sql`excluded.answers`,
								submittedAt: sql`excluded.submitted_at`,
								updatedAt: new Date(),
							},
						}),
				]
			: []),
	]);

	if (plan.last) {
		const [{ total }] = await db
			.select({ total: count() })
			.from(application)
			.where(
				and(eq(application.program, program), eq(application.cycle, cycle)),
			);
		await logActivity({
			actorUserId,
			entityType: "application",
			entityId: `${program} / ${cycle}`,
			verb: "imported",
			newValue: `${total} applications`,
		});
	}

	const touched = [
		...new Set([
			...fresh.flatMap((f) => contactIds.get(f.email) ?? []),
			...patched.map((p) => p.id),
			...entryWrites.map((e) => e.contactId),
		]),
	];
	await reindexQuietly(() => indexPeople(touched));
	await recordCreated(
		db,
		[...companies.created, ...universities.created],
		actorUserId,
		8000,
	);

	return plan.summary;
}
