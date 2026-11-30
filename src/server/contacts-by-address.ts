import { type Db, violates } from "@/db";
import { contact, organization } from "@/db/schema";
import { isProfileKey, linkedinProfile } from "@/lib/linkedin";
import { parseRecipients } from "@/lib/recipients";
import { TRPCError } from "@trpc/server";
import {
	type SQL,
	and,
	inArray,
	isNotNull,
	isNull,
	or,
	sql,
} from "drizzle-orm";

function lowered(addresses: string[]) {
	return [...new Set(addresses.map((a) => a.trim().toLowerCase()))].filter(
		Boolean,
	);
}

export function holdsAnyAddress(addresses: string[]): SQL {
	const wanted = lowered(addresses);
	if (wanted.length === 0) return sql`false`;
	const list = sql.join(
		wanted.map((a) => sql`${a}`),
		sql`, `,
	);
	return and(
		isNull(contact.deletedAt),
		sql`(coalesce(lower(${contact.email}) in (${list}), false) or exists (
			select 1 from unnest(${contact.alternateEmails}) as alternate(address)
			where lower(alternate.address) in (${list})
		))`,
	) as SQL;
}

export function holdsLinkedin(urls: Array<string | null | undefined>): SQL {
	const keys = [
		...new Set(urls.map(linkedinProfile).filter((k): k is string => !!k)),
	];
	if (keys.length === 0) return sql`false`;
	return and(
		isNull(contact.deletedAt),
		inArray(contact.linkedinUrl, keys),
	) as SQL;
}

export function holdsIdentity(input: {
	addresses: string[];
	linkedin: Array<string | null | undefined>;
}): SQL {
	return or(
		holdsAnyAddress(input.addresses),
		holdsLinkedin(input.linkedin),
	) as SQL;
}

export function ownersByLinkedin<
	T extends { linkedinUrl: string | null; createdAt: Date },
>(rows: T[]): Map<string, T> {
	const owners = new Map<string, T>();
	const newestFirst = [...rows].sort(
		(a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
	);
	for (const row of newestFirst)
		if (isProfileKey(row.linkedinUrl)) owners.set(row.linkedinUrl, row);
	return owners;
}

export function identify<T extends { id: string }>(
	incoming: { email: string | null; linkedinUrl: string | null },
	byAddress: Map<string, T>,
	byLinkedin: Map<string, T>,
): { owner: T | null; via: "email" | "linkedin" | null; conflict: T | null } {
	const email = incoming.email?.trim().toLowerCase();
	const key = linkedinProfile(incoming.linkedinUrl);
	const holder = email ? byAddress.get(email) : undefined;
	const profile = key ? byLinkedin.get(key) : undefined;
	if (holder)
		return {
			owner: holder,
			via: "email",
			conflict: profile && profile.id !== holder.id ? profile : null,
		};
	if (profile) return { owner: profile, via: "linkedin", conflict: null };
	return { owner: null, via: null, conflict: null };
}

export function ownersByAddress<
	T extends { email: string | null; alternateEmails: string[] },
>(rows: T[]): Map<string, T> {
	const owners = new Map<string, T>();
	for (const row of rows)
		for (const alt of row.alternateEmails) owners.set(alt.toLowerCase(), row);
	for (const row of rows)
		if (row.email) owners.set(row.email.toLowerCase(), row);
	return owners;
}

export async function planPaste(db: Db, text: string) {
	const { recipients, invalid } = parseRecipients(text);
	if (recipients.length === 0) return { rows: [], invalid };

	const [holders, organizations] = await Promise.all([
		db
			.select({
				id: contact.id,
				name: contact.name,
				email: contact.email,
				alternateEmails: contact.alternateEmails,
			})
			.from(contact)
			.where(holdsAnyAddress(recipients.map((r) => r.email))),
		db
			.select({
				id: organization.id,
				name: organization.name,
				domain: organization.domain,
			})
			.from(organization)
			.where(isNotNull(organization.domain)),
	]);
	const owners = ownersByAddress(holders);
	const byDomain = new Map(
		organizations.map((o) => [o.domain, { id: o.id, name: o.name }]),
	);

	return {
		rows: recipients.map((r) => {
			const email = r.email.toLowerCase();
			const owner = owners.get(email);
			return {
				name: r.name,
				email,
				owner: owner ? { id: owner.id, name: owner.name } : null,
				organization: byDomain.get(email.split("@")[1] ?? "") ?? null,
			};
		}),
		invalid,
	};
}

const IDENTITY_TAKEN = {
	one_contact_per_email: "Somebody with that address is already on the list.",
	one_contact_per_linkedin:
		"Somebody with that LinkedIn profile is already on the list.",
};

export function rethrowIdentityTaken(err: unknown): never {
	for (const [constraint, message] of Object.entries(IDENTITY_TAKEN))
		if (violates(err, constraint))
			throw new TRPCError({ code: "CONFLICT", message });
	throw err;
}
