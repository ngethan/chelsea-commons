import type { ExperienceKind } from "@/lib/experience";
import { namesNothing, organizationKey } from "@/lib/organization-key";

export type NamesSummary = {
	matched: string[];
	created: string[];
	nothing: number;
	unchecked: number;
};

export type ImportSummary = {
	created: number;
	matched: number;
	byLinkedin: number;
	conflicts: number;
	repeats: number;
	applications: { new: number; updated: number; unchanged: number };
	experiences: { added: number; dated: number; linked: number };
	companies: NamesSummary;
	universities: NamesSummary;
	filled: number;
	phones: Array<{ row: number; value: string }>;
};

export type NameAnswers = {
	names: Map<string, Array<{ id: string; name: string; isNew: boolean }>>;
	unanswered: Set<string>;
};

export function namesSummary(
	answers: NameAnswers,
	cells: Array<string | null>,
): NamesSummary {
	const matched = new Set<string>();
	const created = new Set<string>();
	let nothing = 0;
	let unchecked = 0;
	for (const cell of cells) {
		const text = cell?.trim();
		if (!text) continue;
		const named = answers.names.get(text) ?? [];
		if (answers.unanswered.has(text)) unchecked++;
		else if (named.length === 0) nothing++;
		for (const n of named) (n.isNew ? created : matched).add(n.name);
	}
	return { matched: [...matched], created: [...created], nothing, unchecked };
}

function unionNames(a: NamesSummary, b: NamesSummary): NamesSummary {
	const byKey = (names: string[], into: Map<string, string>) => {
		for (const name of names)
			if (!into.has(organizationKey(name)))
				into.set(organizationKey(name), name);
		return into;
	};
	const matched = byKey(b.matched, byKey(a.matched, new Map()));
	const created = byKey(b.created, byKey(a.created, new Map()));
	return {
		matched: [...matched.values()],
		created: [...created].flatMap(([key, name]) =>
			matched.has(key) ? [] : [name],
		),
		nothing: a.nothing + b.nothing,
		unchecked: a.unchecked + b.unchecked,
	};
}

export function addSummary(a: ImportSummary, b: ImportSummary): ImportSummary {
	return {
		created: a.created + b.created,
		matched: a.matched + b.matched,
		byLinkedin: a.byLinkedin + b.byLinkedin,
		conflicts: a.conflicts + b.conflicts,
		repeats: a.repeats + b.repeats,
		applications: {
			new: a.applications.new + b.applications.new,
			updated: a.applications.updated + b.applications.updated,
			unchanged: a.applications.unchanged + b.applications.unchanged,
		},
		experiences: {
			added: a.experiences.added + b.experiences.added,
			dated: a.experiences.dated + b.experiences.dated,
			linked: a.experiences.linked + b.experiences.linked,
		},
		companies: unionNames(a.companies, b.companies),
		universities: unionNames(a.universities, b.universities),
		filled: a.filled + b.filled,
		phones: [...a.phones, ...b.phones],
	};
}

export type PlannedEntry = {
	kind: ExperienceKind;
	cell: string | null;
	key: string;
	organizationId: string | null;
	name: string | null;
	title: string | null;
	startOn: string | null;
	endOn: string | null;
	incoming: boolean;
};

export type OnFile = {
	id: string;
	contactId: string;
	kind: ExperienceKind;
	organizationId: string | null;
	name: string | null;
	title: string | null;
	startOn: string | null;
	endOn: string | null;
	program: string | null;
	cycle: string | null;
};

export type Decision =
	| { do: "add" }
	| { do: "date"; id: string }
	| { do: "link"; id: string };

const textKey = (name: string | null) => `text:${(name ?? "").toLowerCase()}`;
const onFileKey = (e: OnFile) =>
	e.organizationId ? `org:${e.organizationId}` : textKey(e.name);
const sameTitle = (a: string | null, b: string | null) =>
	(a ?? "").toLowerCase() === (b ?? "").toLowerCase();

export function entriesOf(
	kind: ExperienceKind,
	cell: string | null,
	title: string | null,
	answers: NameAnswers,
	dates: { startOn: string; endOn: string } | null,
): PlannedEntry[] {
	const text = cell?.trim() || null;
	const first = {
		kind,
		title,
		startOn: dates?.startOn ?? null,
		endOn: dates?.endOn ?? null,
		incoming: true,
	};
	if (!text || namesNothing(text))
		return title
			? [
					{
						...first,
						cell: null,
						key: textKey(null),
						organizationId: null,
						name: null,
					},
				]
			: [];
	const named = answers.names.get(text) ?? [];
	if (named.length === 0)
		return [
			{
				...first,
				cell: text,
				key: textKey(text),
				organizationId: null,
				name: text,
			},
		];
	const entries = named.map(
		(n, index): PlannedEntry =>
			index === 0
				? {
						...first,
						cell: text,
						key: `org:${n.id}`,
						organizationId: n.id,
						name: named.length === 1 ? text : null,
					}
				: {
						kind,
						cell: text,
						key: `org:${n.id}`,
						organizationId: n.id,
						name: null,
						title: null,
						startOn: null,
						endOn: null,
						incoming: false,
					},
	);
	return entries.filter(
		(e, i) => entries.findIndex((f) => f.key === e.key) === i,
	);
}

export function decide(
	entry: PlannedEntry,
	onFile: OnFile[],
	source: { program: string; cycle: string },
): Decision | null {
	const here = onFile.filter(
		(e) => e.kind === entry.kind && onFileKey(e) === entry.key,
	);
	if (!entry.incoming || entry.kind === "education")
		return here.length ? null : { do: "add" };
	const titled = here.filter((e) => sameTitle(e.title, entry.title));
	const fromHere = (e: OnFile) =>
		e.program === source.program && e.cycle === source.cycle;
	if (titled.some(fromHere)) return null;
	const unchecked = entry.cell
		? onFile.find(
				(e) =>
					e.kind === "work" &&
					fromHere(e) &&
					!e.organizationId &&
					sameTitle(e.title, entry.title) &&
					textKey(e.name) === textKey(entry.cell),
			)
		: undefined;
	if (unchecked) return { do: "link", id: unchecked.id };
	const undated = titled.find((e) => !e.cycle && !e.startOn && !e.endOn);
	return undated ? { do: "date", id: undated.id } : { do: "add" };
}
