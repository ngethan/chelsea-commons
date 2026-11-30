import type { Answer } from "@/lib/application";
import type { ExperienceKind } from "@/lib/experience";
import { formatPhone } from "@/lib/phone";

export const SHEET_HEADERS = [
	"First Name",
	"Last Name",
	"Phone Number",
	"Email Address",
	"University",
	"Companies",
	"Role",
	"LinkedIn URL",
	"Top 3 Professional Accomplishments (Bulleted List)",
] as const;

export const PHONE_COLUMN = SHEET_HEADERS.indexOf("Phone Number");
export const LINKEDIN_COLUMN = SHEET_HEADERS.indexOf("LinkedIn URL");

const ACCOMPLISHMENTS = "Top 3 Professional Accomplishments";
const COMPANIES_SHOWN = 3;

export type SheetRow = string[];

export type Guest = {
	name: string | null;
	email: string | null;
	phone: string | null;
	phoneUnverified: string | null;
	linkedinUrl: string | null;
	experiences: {
		kind: ExperienceKind;
		organizationName: string | null;
		name: string | null;
		title: string | null;
	}[];
	applications: {
		submittedAt: Date | null;
		createdAt: Date;
		answers: Answer[];
	}[];
};

const placeOf = (e: Guest["experiences"][number]) =>
	(e.organizationName ?? e.name ?? "").trim();

function latest(applications: Guest["applications"]) {
	const time = (d: Date | null) => d?.getTime() ?? Number.NEGATIVE_INFINITY;
	return [...applications].sort(
		(a, b) =>
			time(b.submittedAt) - time(a.submittedAt) ||
			b.createdAt.getTime() - a.createdAt.getTime(),
	)[0];
}

export function guestRow(guest: Guest): SheetRow {
	const [first = "", ...rest] = (guest.name ?? "").trim().split(/\s+/);
	const work = guest.experiences.filter((e) => e.kind === "work");
	const school = guest.experiences.find((e) => e.kind === "education");
	const companies = work
		.map(placeOf)
		.filter((p, i, all) => {
			const key = p.toLowerCase();
			return p && all.findIndex((q) => q.toLowerCase() === key) === i;
		})
		.slice(0, COMPANIES_SHOWN);
	const answer = latest(guest.applications)?.answers.find((a) =>
		a.question.startsWith(ACCOMPLISHMENTS),
	);
	return [
		first,
		rest.join(" "),
		formatPhone(guest.phone) || (guest.phoneUnverified ?? ""),
		guest.email ?? "",
		school ? placeOf(school) : "",
		companies.join(", "),
		work[0]?.title ?? "",
		guest.linkedinUrl ?? "",
		answer?.answer ?? "",
	];
}

export const guestRows = (guests: Guest[]): SheetRow[] => guests.map(guestRow);

const typedAsFormula = (cell: string) =>
	/^[=+\-@]/.test(cell) ? `'${cell}` : cell;

function delimited(rows: SheetRow[], separator: string, eol: string) {
	const special = new RegExp(`[${separator}"\\r\\n]`);
	return [[...SHEET_HEADERS], ...rows]
		.map((row) =>
			row
				.map(typedAsFormula)
				.map((cell) =>
					special.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell,
				)
				.join(separator),
		)
		.join(eol);
}

export const sheetCsv = (rows: SheetRow[]) => delimited(rows, ",", "\r\n");

export const sheetTsv = (rows: SheetRow[]) => delimited(rows, "\t", "\n");
