import "./test-copy";
import { parseArgs } from "node:util";
import { db } from "@/db";
import { profileSnapshot } from "@/db/schema";
import { ingestProfile } from "@/server/linkedin-ingest";

const { values } = parseArgs({
	args: process.argv.slice(2).filter((a) => a !== "--"),
	options: { contact: { type: "string" } },
});

const ids = values.contact
	? [values.contact]
	: (
			await db()
				.selectDistinct({ id: profileSnapshot.contactId })
				.from(profileSnapshot)
				.orderBy(profileSnapshot.contactId)
		).map((r) => r.id);

const totals = {
	people: ids.length,
	changed: 0,
	written: 0,
	created: 0,
	matched: 0,
	photos: 0,
};
const failed: string[] = [];
for (const id of ids) {
	const result = await ingestProfile(db(), id).catch((error) => {
		failed.push(id);
		console.error(id, String(error).slice(0, 200));
		return null;
	});
	if (!result) continue;
	totals.changed += Number(result.changed);
	totals.written += result.written;
	totals.created += result.created;
	totals.matched += result.matched;
	totals.photos += Number(result.photo);
}
console.log(JSON.stringify({ ...totals, failed: failed.length }));
