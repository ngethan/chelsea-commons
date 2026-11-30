import type { Answer } from "@/lib/application";
import { emailAddress } from "@/lib/email";
import { linkedinProfile } from "@/lib/linkedin";

export function parseTable(input: string): string[][] {
	const text = input.replace(/^﻿/, "");
	const delimiter = firstLineHasTab(text) ? "\t" : ",";
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let quoted = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (quoted) {
			if (ch !== '"') cell += ch;
			else if (text[i + 1] === '"') {
				cell += '"';
				i++;
			} else quoted = false;
		} else if (ch === '"' && cell === "") quoted = true;
		else if (ch === delimiter) {
			row.push(cell);
			cell = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && text[i + 1] === "\n") i++;
			row.push(cell);
			rows.push(row);
			row = [];
			cell = "";
		} else cell += ch;
	}
	row.push(cell);
	rows.push(row);

	return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function firstLineHasTab(text: string) {
	let quoted = false;
	for (const ch of text) {
		if (ch === '"') quoted = !quoted;
		else if (!quoted && ch === "\t") return true;
		else if (!quoted && (ch === "\n" || ch === "\r")) return false;
	}
	return false;
}

export const IMPORT_FIELDS = {
	name: { label: "Name", aliases: ["name", "full name", "your name"] },
	firstName: {
		label: "First name",
		aliases: ["first name", "first", "given name", "preferred first name"],
	},
	lastName: {
		label: "Last name",
		aliases: ["last name", "last", "surname", "family name"],
	},
	email: {
		label: "Email",
		aliases: ["email", "email address", "e mail", "school email", "your email"],
	},
	phone: {
		label: "Phone",
		aliases: ["phone", "phone number", "mobile", "cell", "cell phone"],
	},
	university: {
		label: "University",
		aliases: ["university", "school", "college", "university name"],
	},
	linkedinUrl: {
		label: "LinkedIn",
		aliases: ["linkedin", "linkedin url", "linkedin profile", "linkedin link"],
	},
	organization: {
		label: "Companies",
		aliases: [
			"incoming company",
			"company",
			"companies",
			"companies past or upcoming",
			"employer",
			"organization",
			"internship company",
		],
	},
	title: {
		label: "Title",
		aliases: ["intern role", "role", "title", "position", "job title"],
	},
	submittedAt: {
		label: "Submitted",
		aliases: ["timestamp", "submitted", "submitted at", "submission date"],
	},
} as const;

export type ImportField = keyof typeof IMPORT_FIELDS;

export type ColumnTarget = ImportField | "answer" | "ignore";

const FIELD_KEYS = Object.keys(IMPORT_FIELDS) as ImportField[];

const normalizeHeader = (header: string) =>
	header
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();

export function guessMapping(headers: string[]): ColumnTarget[] {
	const claimed = new Set<ImportField>();
	return headers.map((header) => {
		const key = normalizeHeader(header);
		if (!key) return "ignore";
		const field = FIELD_KEYS.find(
			(f) =>
				!claimed.has(f) &&
				(IMPORT_FIELDS[f].aliases as readonly string[]).includes(key),
		);
		if (!field) return "answer";
		claimed.add(field);
		return field;
	});
}

export type ImportRow = {
	row: number;
	email: string;
	name: string | null;
	phone: string | null;
	university: string | null;
	linkedinUrl: string | null;
	organization: string | null;
	title: string | null;
	submittedAt: Date | null;
	answers: Answer[];
};

export type SkippedRow = { row: number; reason: string };

export function buildRows(
	table: string[][],
	mapping: ColumnTarget[],
): { rows: ImportRow[]; skipped: SkippedRow[] } {
	const [headers = [], ...body] = table;
	const keys = answerKeys(headers);
	const skipped: SkippedRow[] = [];
	const built: Array<ImportRow & { at: number }> = [];

	body.forEach((cells, index) => {
		const at = index + 2;
		const values: Partial<Record<ImportField, string>> = {};
		const answered: Array<Answer & { col: number }> = [];
		mapping.forEach((target, col) => {
			const value = (cells[col] ?? "").trim();
			if (!value || target === "ignore") return;
			if (target === "answer")
				answered.push({ col, question: keys[col], answer: value });
			else values[target] ??= value;
		});

		const email = emailAddress.safeParse(values.email ?? "");
		if (!email.success) {
			skipped.push({
				row: at,
				reason: values.email ? `Unreadable email: ${values.email}` : "No email",
			});
			return;
		}

		let submittedAt: Date | null = null;
		if (values.submittedAt) {
			const parsed = new Date(values.submittedAt);
			if (Number.isNaN(parsed.getTime())) {
				const col = mapping.indexOf("submittedAt");
				answered.push({ col, question: keys[col], answer: values.submittedAt });
			} else submittedAt = parsed;
		}
		const answers = answered
			.sort((a, b) => a.col - b.col)
			.map(({ question, answer }) => ({ question, answer }));

		built.push({
			at,
			row: at,
			email: email.data,
			name:
				values.name ??
				([values.firstName, values.lastName].filter(Boolean).join(" ") || null),
			phone: values.phone ?? null,
			university: values.university ?? null,
			linkedinUrl: values.linkedinUrl ?? null,
			organization: values.organization ?? null,
			title: values.title ?? null,
			submittedAt,
			answers,
		});
	});

	const { kept, dropped } = latestByEmail(built);
	for (const row of dropped)
		skipped.push({ row: row.at, reason: "Submitted again later" });
	skipped.sort((a, b) => a.row - b.row);

	return { rows: kept.map(({ at: _, ...row }) => row), skipped };
}

function answerKeys(headers: string[]) {
	const seen = new Map<string, number>();
	return headers.map((raw, col) => {
		const header = raw.trim() || `Column ${col + 1}`;
		const n = (seen.get(header) ?? 0) + 1;
		seen.set(header, n);
		return n === 1 ? header : `${header} (${n})`;
	});
}

export function latestByEmail<
	T extends { email: string; submittedAt: Date | null },
>(rows: T[]): { kept: T[]; dropped: T[] } {
	return latestBy(rows, (row) => row.email);
}

export function latestBy<T extends { submittedAt: Date | null }>(
	rows: T[],
	key: (row: T) => string,
): { kept: T[]; dropped: T[] } {
	const winner = new Map<string, T>();
	const dropped: T[] = [];
	for (const row of rows) {
		const prev = winner.get(key(row));
		if (
			prev?.submittedAt &&
			row.submittedAt &&
			prev.submittedAt > row.submittedAt
		) {
			dropped.push(row);
			continue;
		}
		if (prev) dropped.push(prev);
		winner.set(key(row), row);
	}
	return { kept: [...winner.values()], dropped };
}

export function chunkByPerson<
	T extends { email: string; linkedinUrl: string | null },
>(rows: T[], size: number): T[][] {
	const people = new Map<string, T[]>();
	for (const row of rows) {
		const key = linkedinProfile(row.linkedinUrl) ?? row.email;
		people.set(key, [...(people.get(key) ?? []), row]);
	}
	const chunks: T[][] = [];
	for (const same of people.values()) {
		const last = chunks.at(-1);
		if (last && last.length + same.length <= size) last.push(...same);
		else chunks.push([...same]);
	}
	return chunks;
}

export const FILLABLE = ["name", "linkedinUrl"] as const;

type Fillable = (typeof FILLABLE)[number];

export function fillEmpty(
	existing: Record<Fillable, string | null>,
	incoming: Record<Fillable, string | null>,
): Partial<Record<Fillable, string>> {
	const patch: Partial<Record<Fillable, string>> = {};
	for (const field of FILLABLE) {
		const value = incoming[field];
		if (value && !existing[field]?.trim()) patch[field] = value;
	}
	return patch;
}

export function applicationChange(
	existing: { answers: Answer[]; submittedAt: Date | null } | undefined,
	row: { answers: Answer[]; submittedAt: Date | null },
): "new" | "updated" | "unchanged" {
	if (!existing) return "new";
	const same =
		(existing.submittedAt?.getTime() ?? null) ===
			(row.submittedAt?.getTime() ?? null) &&
		sameAnswers(existing.answers, row.answers);
	return same ? "unchanged" : "updated";
}

function sameAnswers(a: Answer[], b: Answer[]) {
	return (
		a.length === b.length &&
		a.every((x, i) => x.question === b[i].question && x.answer === b[i].answer)
	);
}
