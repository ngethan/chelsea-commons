import "./test-copy";
import { parseArgs } from "node:util";
import { db } from "@/db";
import { contact } from "@/db/schema";
import { LINKEDIN_PROFILE_PREFIX } from "@/lib/linkedin";
import { type LinkedInOutcome, costOf } from "@/lib/linkedin-profile";
import {
	PRICE_USD,
	callTreg,
	recordPull,
	saveLocally,
} from "@/server/linkedin-fetch";
import { and, isNull, like, or, sql } from "drizzle-orm";

const { values } = parseArgs({
	args: process.argv.slice(2).filter((a) => a !== "--"),
	options: {
		limit: { type: "string" },
		"max-usd": { type: "string" },
		concurrency: { type: "string", default: "3" },
		refetch: { type: "boolean", default: false },
	},
});

const key = process.env.TREG_API_KEY;
const maxUsd = Number(values["max-usd"]);
const limit = values.limit ? Number(values.limit) : undefined;
if (!key || !(maxUsd > 0) || (limit !== undefined && !(limit > 0))) {
	console.error(
		"usage: fetch-linkedin.ts --max-usd <dollars> [--limit n] [--concurrency n] [--refetch]  (needs TREG_API_KEY)",
	);
	process.exit(1);
}
const token: string = key;

const people = await db()
	.select({ id: contact.id, url: contact.linkedinUrl })
	.from(contact)
	.where(
		and(
			isNull(contact.deletedAt),
			like(contact.linkedinUrl, `${LINKEDIN_PROFILE_PREFIX}%`),
			values.refetch
				? undefined
				: or(
						isNull(contact.linkedinOutcome),
						sql`${contact.linkedinOutcome} = 'error'`,
					),
		),
	)
	.orderBy(sql`md5(${contact.id}::text)`)
	.limit(limit ?? 100_000);

let spent = 0;
let inFlight = 0;
let stopped = false;
const counts: Record<LinkedInOutcome | "unchanged", number> = {
	found: 0,
	empty: 0,
	not_found: 0,
	error: 0,
	unchanged: 0,
};
const queue = people.flatMap((p) => (p.url ? [{ id: p.id, url: p.url }] : []));

async function worker() {
	for (let person = queue.shift(); person; person = queue.shift()) {
		if (spent + (inFlight + 1) * PRICE_USD > maxUsd) {
			stopped = true;
			return;
		}
		inFlight++;
		const { url } = person;
		const fetchedAt = new Date();
		const raw = await callTreg(url, token);
		inFlight--;
		spent += costOf(raw) || PRICE_USD;
		const pull = { contactId: person.id, url, fetchedAt, raw };
		await saveLocally(".data/linkedin", pull);
		const { outcome, changed } = await recordPull(db(), pull);
		counts[outcome]++;
		if (!changed) counts.unchanged++;
		if (raw.status === 429) await new Promise((r) => setTimeout(r, 5000));
	}
}

await Promise.all(
	Array.from({ length: Math.max(1, Number(values.concurrency)) }, worker),
);
console.log(
	JSON.stringify({
		selected: people.length,
		...counts,
		spentUsd: Number(spent.toFixed(4)),
		stoppedAtCap: stopped,
	}),
);
