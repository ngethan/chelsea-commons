import "./test-copy";
import { existsSync } from "node:fs";
import { db, runWrites } from "@/db";
import { organization } from "@/db/schema";
import { organizationKey } from "@/lib/organization-key";
import { ORGANIZATION_KINDS } from "@/lib/organization-kind";
import { classifyNames } from "@/server/classify-names";
import { ORGANIZATION_PAGES } from "@/server/linkedin-fetch";
import { fillLogos } from "@/server/logos";
import { and, eq, isNull } from "drizzle-orm";

const totals = { asked: 0, domains: 0, logos: 0 };
for (const kind of ORGANIZATION_KINDS) {
	const rows = (
		await db()
			.select({ id: organization.id, name: organization.name })
			.from(organization)
			.where(and(eq(organization.kind, kind), isNull(organization.domain)))
	).filter((r) => !existsSync(`${ORGANIZATION_PAGES}/${r.id}.json`));
	totals.asked += rows.length;
	const answers = await classifyNames(
		kind,
		rows.map((r) => r.name),
		[],
	);
	const filled = rows.flatMap((row) => {
		const named = answers.get(row.name) ?? [];
		const [only] = named;
		return named.length === 1 &&
			only.domain &&
			organizationKey(only.name) === organizationKey(row.name)
			? [{ id: row.id, domain: only.domain }]
			: [];
	});
	await runWrites(
		db(),
		filled.map(({ id, domain }) =>
			db()
				.update(organization)
				.set({ domain })
				.where(and(eq(organization.id, id), isNull(organization.domain))),
		),
	);
	totals.domains += filled.length;
	totals.logos += await fillLogos(
		db(),
		filled.map((f) => f.id),
		{ budgetMs: 45 * 60_000 },
	);
	console.log(kind, JSON.stringify(totals));
}
console.log(JSON.stringify(totals));
