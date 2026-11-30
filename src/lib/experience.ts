import { z } from "zod";

export const EXPERIENCE_KINDS = ["work", "education"] as const;
export type ExperienceKind = (typeof EXPERIENCE_KINDS)[number];

export const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

export const partialDate = z
	.string()
	.trim()
	.nullish()
	.transform((v) => v || null)
	.refine(
		(v) => v === null || PARTIAL_DATE.test(v),
		"A year, or a year and month.",
	);

const optionalText = z
	.string()
	.trim()
	.max(300)
	.nullish()
	.transform((v) => v || null);

export const experienceFields = z
	.object({
		kind: z.enum(EXPERIENCE_KINDS),
		organizationId: z
			.uuid()
			.nullish()
			.transform((v) => v || null),
		name: optionalText,
		title: optionalText,
		startOn: partialDate,
		endOn: partialDate,
	})
	.refine((e) => e.organizationId || e.name || e.title, {
		message: "An organization or a title is needed.",
	})
	.refine(
		(e) =>
			!e.startOn ||
			!e.endOn ||
			e.startOn.padEnd(7, "-01") <= e.endOn.padEnd(7, "-12"),
		{
			message: "It ends before it starts.",
			path: ["endOn"],
		},
	);

export type ExperienceInput = z.output<typeof experienceFields>;

const SEASONS: Record<string, [string, string]> = {
	winter: ["01", "03"],
	spring: ["03", "05"],
	summer: ["06", "08"],
	fall: ["09", "12"],
	autumn: ["09", "12"],
};

export function cycleDates(
	cycle: string,
): { startOn: string; endOn: string } | null {
	const words = cycle.toLowerCase().match(/[a-z]+|\d+/g) ?? [];
	if (words.length !== 2) return null;
	const season = words.find((w) => w in SEASONS);
	const digits = words.find((w) => /^\d+$/.test(w));
	if (!season || !digits) return null;
	const year =
		digits.length === 4 ? digits : digits.length === 2 ? `20${digits}` : null;
	if (!year) return null;
	const [from, to] = SEASONS[season];
	return { startOn: `${year}-${from}`, endOn: `${year}-${to}` };
}

export const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

export function formatPartialDate(value: string | null): string {
	if (!value) return "";
	const [year, month] = value.split("-");
	return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

export function formatRange(startOn: string | null, endOn: string | null) {
	if (!startOn && !endOn) return "";
	if (!startOn) return formatPartialDate(endOn);
	return `${formatPartialDate(startOn)} – ${endOn ? formatPartialDate(endOn) : "Present"}`;
}

export type ExperiencePhase = "incoming" | "current" | "past";

export function experiencePhase(
	e: { startOn: string | null; endOn: string | null },
	today: string,
): ExperiencePhase | null {
	const at = (value: string) => today.slice(0, value.length);
	if (e.startOn && e.startOn > at(e.startOn)) return "incoming";
	if (e.endOn) return e.endOn < at(e.endOn) ? "past" : "current";
	return e.startOn ? "current" : null;
}

export const thisMonth = () => new Date().toISOString().slice(0, 7);
