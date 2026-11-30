import { APPLICATION_STAGES } from "@/lib/application";
import { SEGMENTS } from "@/lib/segment";
import { z } from "zod";

export const recipientFilter = z.object({
	segments: z.array(z.enum(SEGMENTS)).default([]),
	tags: z.array(z.string().trim().min(1)).default([]),
	programs: z.array(z.string().trim().min(1)).default([]),
	cycles: z.array(z.string().trim().min(1)).default([]),
	stages: z.array(z.enum(APPLICATION_STAGES)).default([]),
});

export type RecipientFilter = z.infer<typeof recipientFilter>;

export const EMPTY_FILTER: RecipientFilter = recipientFilter.parse({});

export const filterIsEmpty = (f: RecipientFilter) =>
	Object.values(f).every((values) => values.length === 0);

export function sameFilter(a: RecipientFilter, b: RecipientFilter) {
	const key = (f: RecipientFilter) =>
		JSON.stringify(
			Object.entries({ ...EMPTY_FILTER, ...f })
				.sort(([x], [y]) => x.localeCompare(y))
				.map(([k, v]) => [k, [...v].sort()]),
		);
	return key(a) === key(b);
}

export const EXCLUSIONS = [
	"no_address",
	"invalid_address",
	"unsubscribed",
	"bounced",
] as const;
export type Exclusion = (typeof EXCLUSIONS)[number];

export const EXCLUSION_LABEL: Record<Exclusion, string> = {
	no_address: "No address",
	invalid_address: "Invalid address",
	unsubscribed: "Unsubscribed",
	bounced: "Bounced",
};

export const CAMPAIGN_STATUSES = ["draft", "sending", "sent"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_STATUS_TEXT: Record<
	CampaignStatus,
	{ label: string; tone: "neutral" | "primary" | "success" }
> = {
	draft: { label: "Draft", tone: "neutral" },
	sending: { label: "Sending", tone: "primary" },
	sent: { label: "Sent", tone: "success" },
};

export const RECIPIENT_STATUSES = [
	"queued",
	"sending",
	"sent",
	"failed",
	"skipped",
	"bounced",
	"complained",
] as const;
export type RecipientStatus = (typeof RECIPIENT_STATUSES)[number];

export const DELIVERED = [
	"sent",
	"bounced",
	"complained",
] as const satisfies RecipientStatus[];

export const RECIPIENT_STATUS_TEXT: Record<
	RecipientStatus,
	{ label: string; tone: "neutral" | "success" | "warning" }
> = {
	queued: { label: "Queued", tone: "neutral" },
	sending: { label: "Sending", tone: "neutral" },
	sent: { label: "Sent", tone: "success" },
	failed: { label: "Failed", tone: "warning" },
	skipped: { label: "Skipped", tone: "neutral" },
	bounced: { label: "Bounced", tone: "warning" },
	complained: { label: "Spam report", tone: "warning" },
};

export const MERGE_FIELD = "{{first_name}}";

export const MERGE_FALLBACK = "there";

const MERGE = /\{\{\s*first_name\s*\}\}/gi;

export function firstName(name: string | null | undefined): string | null {
	return name?.trim().split(/\s+/)[0] || null;
}

export function fillMergeFields(text: string, name: string | null | undefined) {
	return text.replace(MERGE, () => firstName(name) ?? MERGE_FALLBACK);
}

const escapeHtml = (text: string) =>
	text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

export function renderCampaign(opts: {
	subject: string;
	body: string;
	name: string | null | undefined;
	unsubscribeUrl: string;
	postalAddress?: string | null;
}) {
	const body = fillMergeFields(opts.body, opts.name).trim();
	const postal = opts.postalAddress?.trim() || null;
	const paragraphs = body.split(/\n\s*\n/);

	const text = [
		...paragraphs,
		["--", `Unsubscribe: ${opts.unsubscribeUrl}`, postal]
			.filter(Boolean)
			.join("\n"),
	].join("\n\n");

	const html = [
		...paragraphs.map(
			(p) => `<div>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</div>`,
		),
		[
			"<div>--</div>",
			`<div><a href="${escapeHtml(opts.unsubscribeUrl)}">Unsubscribe</a></div>`,
			postal ? `<div>${escapeHtml(postal)}</div>` : "",
		].join(""),
	].join("<br>");

	return {
		subject: fillMergeFields(opts.subject, opts.name).trim(),
		text,
		html: `<div dir="ltr">${html}</div>`,
	};
}
