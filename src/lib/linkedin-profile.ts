import {
	type ExperienceInput,
	MONTHS,
	experienceFields,
} from "@/lib/experience";

export const LINKEDIN_OUTCOMES = [
	"found",
	"empty",
	"not_found",
	"error",
] as const;
export type LinkedInOutcome = (typeof LINKEDIN_OUTCOMES)[number];

export const OUTCOME_LABEL: Record<LinkedInOutcome, string> = {
	found: "Found",
	empty: "Nothing shown",
	not_found: "Not found",
	error: "Failed",
};

export type TregResponse = { status: number; body: unknown };

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v);

export const outputOf = (body: unknown) =>
	isObject(body) && isObject(body.output) ? body.output : null;

export function profileOf(body: unknown): Record<string, unknown> | null {
	const output = outputOf(body);
	const data =
		output?.found === true && isObject(output.data) ? output.data : null;
	return typeof data?.publicIdentifier === "string" ? data : null;
}

export function costOf({ body }: TregResponse): number {
	return isObject(body) && typeof body.costUsd === "number" ? body.costUsd : 0;
}

const listOf = (v: unknown) => (Array.isArray(v) ? v : []);

export function outcomeOf({ status, body }: TregResponse): LinkedInOutcome {
	if (status !== 200 || !isObject(body)) return "error";
	const output = outputOf(body);
	if (output?.found === false && output.reason === "not_found")
		return "not_found";
	const profile = profileOf(body);
	if (!profile) return "error";
	return profileEntries(profile).length ? "found" : "empty";
}

export function linkedinDate(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const text = value.trim().toLowerCase();
	if (/^\d{4}$/.test(text)) return text;
	const [, month, year] = text.match(/^([a-z]{3})[a-z]* (\d{4})$/) ?? [];
	const at = MONTHS.findIndex((m) => m.toLowerCase() === month);
	return at < 0 ? null : `${year}-${String(at + 1).padStart(2, "0")}`;
}

const textOf = (v: unknown) =>
	typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null;

function entry(fields: Record<string, unknown>): ExperienceInput | null {
	const dated = experienceFields.safeParse(fields);
	if (dated.success) return dated.data;
	const undated = experienceFields.safeParse({
		...fields,
		startOn: null,
		endOn: null,
	});
	return undated.success ? undated.data : null;
}

export function organizationPage(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const [, kind, slug] =
		value
			.trim()
			.toLowerCase()
			.match(
				/^https:\/\/(?:www\.)?linkedin\.com\/(company|school)\/([^/?#]+)/,
			) ?? [];
	return slug ? `https://www.linkedin.com/${kind}/${slug}` : null;
}

export type ProfileEntry = { entry: ExperienceInput; page: string | null };

export const entriesOf = (profile: Record<string, unknown>) =>
	profileEntries(profile).map((p) => p.entry);

export function profileEntries(
	profile: Record<string, unknown>,
): ProfileEntry[] {
	const work = listOf(profile.experience).map((e) => ({
		page: organizationPage(e?.companyLinkedinUrl),
		entry: entry({
			kind: "work",
			name: textOf(e?.companyName),
			title: textOf(e?.position),
			startOn: linkedinDate(e?.startDate),
			endOn: linkedinDate(e?.endDate),
		}),
	}));
	const education = listOf(profile.education).map((e) => ({
		page: organizationPage(e?.schoolUrl),
		entry: entry({
			kind: "education",
			name: textOf(e?.school),
			title: textOf(
				[textOf(e?.degree), textOf(e?.fieldOfStudy)].filter(Boolean).join(", "),
			),
			startOn: linkedinDate(e?.startDate),
			endOn: linkedinDate(e?.endDate),
		}),
	}));
	return [...work, ...education].filter(
		(p): p is ProfileEntry => p.entry !== null,
	);
}

export function photoOf(profile: Record<string, unknown>): string | null {
	const url = profile.photo;
	return typeof url === "string" && url.startsWith("https://") ? url : null;
}

export const PROFILE_UPDATED = "profile updated";

const NOT_A_SITE =
	/(^|\.)(linkedin\.com|linktr\.ee|bit\.ly|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|google\.com|notion\.site|github\.com|harmonic\.ai)$/;

function domainOf(website: string | null) {
	if (!website) return null;
	try {
		const host = new URL(
			website.includes("://") ? website : `https://${website}`,
		).hostname
			.toLowerCase()
			.replace(/^www\./, "");
		return host.includes(".") && !NOT_A_SITE.test(host) ? host : null;
	} catch {
		return null;
	}
}

export function organizationSite(body: unknown): {
	domain: string | null;
	logo: string | null;
} {
	const top = isObject(body) ? body : {};
	const data = isObject(top.data) ? top.data : top;
	const text = (v: unknown) => (typeof v === "string" && v ? v : null);
	return {
		domain: domainOf(
			text(data.website) ?? text(data.websiteUrl) ?? text(data.domain),
		),
		logo: text(data.logo) ?? text(data.logoUrl),
	};
}
