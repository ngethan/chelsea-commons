import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import type { Db } from "@/db";
import { contact, profileSnapshot } from "@/db/schema";
import {
	type LinkedInOutcome,
	type TregResponse,
	costOf,
	organizationSite,
	outcomeOf,
	outputOf,
	profileOf,
} from "@/lib/linkedin-profile";
import { and, desc, eq, ne, sql } from "drizzle-orm";

export const PROVIDER = "treg:anyapi.linkedin.user.profile.full";
export const PRICE_USD = 0.0042;
const ENDPOINT = "https://treg.to/call/anyapi.linkedin.user.profile.full";

const withoutNul = (_key: string, v: unknown) =>
	typeof v === "string" ? v.replaceAll("\u0000", "") : v;

async function treg(url: string, init: RequestInit): Promise<TregResponse> {
	try {
		const res = await fetch(url, {
			...init,
			signal: AbortSignal.timeout(60_000),
		});
		const text = await res.text();
		let body: unknown = text.replaceAll("\u0000", "");
		try {
			body = JSON.parse(text, withoutNul);
		} catch {}
		return { status: res.status, body };
	} catch (err) {
		return { status: 0, body: String(err) };
	}
}

export const callTreg = (url: string, token: string) =>
	treg(ENDPOINT, {
		method: "POST",
		headers: { "X-Treg-Token": token, "Content-Type": "application/json" },
		body: JSON.stringify({ url }),
	});

export const ORGANIZATION_PAGES = ".data/linkedin-orgs";

const ORGANIZATION_PROVIDERS = [
	{
		id: "tikhub.x.linkedin-web-v2-get-company-profile",
		param: "url",
		slash: "/",
		usd: 0.001,
	},
	{
		id: "fetchinio.linkedin.company.profile",
		param: "companyUrlOrUrn",
		slash: "",
		usd: 0.0015,
	},
] as const;

export const ORGANIZATION_PRICE_USD = ORGANIZATION_PROVIDERS.reduce(
	(sum, p) => sum + p.usd,
	0,
);

export async function callOrganizationPage(page: string, token: string) {
	let spentUsd = 0;
	let last: TregResponse & { provider: string } = {
		provider: "",
		status: 0,
		body: null,
	};
	for (const p of ORGANIZATION_PROVIDERS) {
		const raw = await treg(
			`https://treg.to/call/${p.id}?${p.param}=${encodeURIComponent(page + p.slash)}`,
			{ headers: { "X-Treg-Token": token } },
		);
		spentUsd += p.usd;
		last = { provider: p.id, ...raw };
		const site = organizationSite(raw.body);
		if (raw.status === 200 && (site.domain || site.logo)) break;
	}
	return { ...last, spentUsd };
}

export function contentHash(raw: TregResponse): string {
	const content = profileOf(raw.body) ?? outputOf(raw.body) ?? raw;
	return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

export async function saveLocally(
	dir: string,
	pull: { contactId: string; url: string; fetchedAt: Date; raw: TregResponse },
) {
	const folder = `${dir}/${pull.contactId}`;
	await mkdir(folder, { recursive: true });
	const file = `${folder}/${pull.fetchedAt.toISOString().replace(/[:.]/g, "-")}.json`;
	await writeFile(file, `${JSON.stringify({ provider: PROVIDER, ...pull })}\n`);
	return file;
}

export async function recordPull(
	db: Db,
	pull: { contactId: string; url: string; fetchedAt: Date; raw: TregResponse },
): Promise<{ outcome: LinkedInOutcome; changed: boolean }> {
	const { raw } = pull;
	const outcome = outcomeOf(raw);
	const hash = contentHash(raw);
	const cost = costOf(raw);
	const [latest] = await db
		.select({
			id: profileSnapshot.id,
			outcome: profileSnapshot.outcome,
			contentHash: profileSnapshot.contentHash,
		})
		.from(profileSnapshot)
		.where(
			and(
				eq(profileSnapshot.contactId, pull.contactId),
				outcome === "error"
					? eq(profileSnapshot.outcome, "error")
					: ne(profileSnapshot.outcome, "error"),
			),
		)
		.orderBy(desc(profileSnapshot.fetchedAt))
		.limit(1);
	const same = latest?.contentHash === hash && latest.outcome === outcome;
	await db.batch([
		same
			? db
					.update(profileSnapshot)
					.set({
						checkedAt: pull.fetchedAt,
						costUsd: sql`${profileSnapshot.costUsd} + ${cost}`,
					})
					.where(eq(profileSnapshot.id, latest.id))
			: db.insert(profileSnapshot).values({
					contactId: pull.contactId,
					provider: PROVIDER,
					url: pull.url,
					fetchedAt: pull.fetchedAt,
					checkedAt: pull.fetchedAt,
					outcome,
					raw: raw,
					contentHash: hash,
					costUsd: cost,
				}),
		db
			.update(contact)
			.set({ linkedinCheckedAt: pull.fetchedAt, linkedinOutcome: outcome })
			.where(eq(contact.id, pull.contactId)),
	]);
	return { outcome, changed: !same };
}
