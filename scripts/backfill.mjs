import { linkedinProfile } from "../src/lib/linkedin.ts";
import { readPhone } from "../src/lib/phone.ts";

export async function backfill(sql) {
	const unverified = await sql`
		select id, phone_unverified as typed from contact
		where phone_unverified is not null`;
	const read = unverified.flatMap((r) => {
		const e164 = readPhone(r.typed);
		return e164 ? [{ id: r.id, value: e164 }] : [];
	});
	if (read.length)
		await sql`
			update contact set phone = r.value, phone_unverified = null
			from jsonb_to_recordset(${JSON.stringify(read)}::jsonb) as r(id uuid, value text)
			where contact.id = r.id`;

	const profiles = await sql`
		select id, linkedin_url as typed from contact
		where linkedin_url !~ '^https://www[.]linkedin[.]com/in/[a-z0-9%_-]+$'`;
	const keyed = profiles.flatMap((r) => {
		const key = linkedinProfile(r.typed);
		return key && key !== r.typed ? [{ id: r.id, value: key }] : [];
	});
	if (keyed.length)
		await sql`
			update contact set linkedin_url = r.value
			from jsonb_to_recordset(${JSON.stringify(keyed)}::jsonb) as r(id uuid, value text)
			where contact.id = r.id`;

	return {
		phonesRead: read.length,
		phonesUnread: unverified.length - read.length,
		linkedinKeyed: keyed.length,
	};
}
