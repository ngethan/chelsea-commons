import "./test-copy";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { db } from "@/db";
import { contact, experience, organization } from "@/db/schema";
import { organizationSite } from "@/lib/linkedin-profile";
import {
	ORGANIZATION_PAGES,
	ORGANIZATION_PRICE_USD,
	callOrganizationPage,
} from "@/server/linkedin-fetch";
import {
	and,
	countDistinct,
	desc,
	eq,
	gte,
	isNotNull,
	isNull,
} from "drizzle-orm";

const { values } = parseArgs({
	args: process.argv.slice(2).filter((a) => a !== "--"),
	options: {
		"max-usd": { type: "string" },
		"min-people": { type: "string", default: "1" },
		concurrency: { type: "string", default: "3" },
		refetch: { type: "boolean", default: false },
	},
});

const key = process.env.TREG_API_KEY;
const maxUsd = Number(values["max-usd"]);
const minPeople = Number(values["min-people"]);
if (!key || !(maxUsd > 0) || !(minPeople >= 0)) {
	console.error(
		"usage: fetch-linkedin-orgs.ts --max-usd <dollars> [--min-people n] [--concurrency n] [--refetch]  (needs TREG_API_KEY)",
	);
	process.exit(1);
}
const token: string = key;

const people = countDistinct(contact.id);
const targets = await db()
	.select({ id: organization.id, page: organization.linkedinUrl })
	.from(organization)
	.leftJoin(experience, eq(experience.organizationId, organization.id))
	.leftJoin(
		contact,
		and(eq(contact.id, experience.contactId), isNull(contact.deletedAt)),
	)
	.where(and(isNotNull(organization.linkedinUrl), isNull(organization.logoUrl)))
	.groupBy(organization.id)
	.having(gte(people, minPeople))
	.orderBy(desc(people), organization.id);

await mkdir(ORGANIZATION_PAGES, { recursive: true });
const fileOf = (id: string) => `${ORGANIZATION_PAGES}/${id}.json`;
const queue = targets.flatMap((t) =>
	t.page && (values.refetch || !existsSync(fileOf(t.id)))
		? [{ id: t.id, page: t.page }]
		: [],
);
const totals = {
	selected: targets.length,
	asked: 0,
	found: 0,
	missed: 0,
	spentUsd: 0,
	stoppedAtCap: false,
};
let inFlight = 0;

async function worker() {
	for (let target = queue.shift(); target; target = queue.shift()) {
		if (totals.spentUsd + (inFlight + 1) * ORGANIZATION_PRICE_USD > maxUsd) {
			totals.stoppedAtCap = true;
			return;
		}
		inFlight++;
		const got = await callOrganizationPage(target.page, token);
		inFlight--;
		totals.asked++;
		totals.spentUsd += got.spentUsd;
		const site = organizationSite(got.body);
		if (site.domain || site.logo) totals.found++;
		else totals.missed++;
		await writeFile(
			fileOf(target.id),
			`${JSON.stringify({ id: target.id, url: target.page, ...got })}\n`,
		);
	}
}

await Promise.all(
	Array.from({ length: Math.max(1, Number(values.concurrency)) }, worker),
);
console.log(
	JSON.stringify({ ...totals, spentUsd: Number(totals.spentUsd.toFixed(4)) }),
);
