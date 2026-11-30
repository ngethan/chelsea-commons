import "./test-copy";
import { readFileSync, readdirSync } from "node:fs";
import { db } from "@/db";
import { organization } from "@/db/schema";
import { organizationSite } from "@/lib/linkedin-profile";
import { ORGANIZATION_PAGES } from "@/server/linkedin-fetch";
import { adoptLogo, fillLogos } from "@/server/logos";
import { safeGet } from "@/server/safe-fetch";
import { and, eq, isNull } from "drizzle-orm";

const totals = { pages: 0, domains: 0, fromLinkedIn: 0, fromSite: 0, none: 0 };
for (const file of readdirSync(ORGANIZATION_PAGES).filter((f) =>
	f.endsWith(".json"),
)) {
	const saved: { id?: unknown; body?: unknown } = JSON.parse(
		readFileSync(`${ORGANIZATION_PAGES}/${file}`, "utf8"),
	);
	if (typeof saved.id !== "string") continue;
	const { id } = saved;
	const [row] = await db()
		.select({ id: organization.id, domain: organization.domain })
		.from(organization)
		.where(and(eq(organization.id, id), isNull(organization.logoUrl)));
	if (!row) continue;
	totals.pages++;
	const site = organizationSite(saved.body);
	const domain = row.domain ?? site.domain ?? undefined;
	if (domain && !row.domain) totals.domains++;
	const got = site.logo
		? await safeGet(site.logo, 4_000_000).catch(() => null)
		: null;
	const stored = got
		? await adoptLogo(db(), id, got.bytes, domain).catch(() => false)
		: false;
	if (stored) {
		totals.fromLinkedIn++;
		continue;
	}
	if (domain) {
		await db()
			.update(organization)
			.set({ domain })
			.where(and(eq(organization.id, id), isNull(organization.domain)));
		if ((await fillLogos(db(), [id])) > 0) {
			totals.fromSite++;
			continue;
		}
	}
	totals.none++;
}
console.log(JSON.stringify(totals));
