import type { Db } from "@/db";
import { contact } from "@/db/schema";
import { appBaseUrl } from "@/lib/base-url";
import { holdsAnyAddress, holdsLinkedin } from "@/server/contacts-by-address";
import { and, eq, isNull, or, sql } from "drizzle-orm";

const TOKEN = /^[0-9a-f]{64}$/;

export async function contactFromToken(
	db: Db,
	token: string,
): Promise<string | null> {
	if (!TOKEN.test(token)) return null;
	const [row] = await db
		.select({ id: contact.id })
		.from(contact)
		.where(eq(contact.unsubscribeToken, token))
		.limit(1);
	return row?.id ?? null;
}

export function mailBaseUrl() {
	return (
		process.env.BETTER_AUTH_URL ??
		(process.env.VERCEL_PROJECT_PRODUCTION_URL
			? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
			: appBaseUrl())
	).replace(/\/$/, "");
}

export function unsubscribeUrl(token: string) {
	return `${mailBaseUrl()}/unsubscribe/${token}`;
}

export async function optOut(db: Db, contactId: string) {
	const [row] = await db
		.select({
			email: contact.email,
			alternates: contact.alternateEmails,
			linkedinUrl: contact.linkedinUrl,
		})
		.from(contact)
		.where(eq(contact.id, contactId));
	if (!row) return;
	await db
		.update(contact)
		.set({ unsubscribedAt: sql`now()` })
		.where(
			and(
				isNull(contact.unsubscribedAt),
				or(
					eq(contact.id, contactId),
					holdsAnyAddress([row.email ?? "", ...row.alternates]),
					holdsLinkedin([row.linkedinUrl]),
				),
			),
		);
}
