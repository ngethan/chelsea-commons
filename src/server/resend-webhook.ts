import { createHmac, timingSafeEqual } from "node:crypto";
import type { Db } from "@/db";
import { campaignRecipient } from "@/db/schema";
import { optOut } from "@/server/unsubscribe";
import { eq } from "drizzle-orm";

const TOLERANCE_SECONDS = 5 * 60;

export function verifySvix(
	secret: string,
	headers: {
		id: string | null;
		timestamp: string | null;
		signature: string | null;
	},
	body: string,
	nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
	const { id, timestamp, signature } = headers;
	if (!id || !timestamp || !signature) return false;
	const sent = Number(timestamp);
	if (
		!Number.isInteger(sent) ||
		Math.abs(nowSeconds - sent) > TOLERANCE_SECONDS
	)
		return false;

	const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
	const expected = createHmac("sha256", key)
		.update(`${id}.${timestamp}.${body}`)
		.digest();

	return signature.split(" ").some((entry) => {
		const [version, value] = entry.split(",");
		if (version !== "v1" || !value) return false;
		const given = Buffer.from(value, "base64");
		return given.length === expected.length && timingSafeEqual(given, expected);
	});
}

const SETTLING_MS = 60 * 60 * 1000;

type ResendEvent = {
	type?: string;
	data?: {
		email_id?: string;
		created_at?: string;
		bounce?: { type?: string; message?: string };
	};
};

export async function applyResendEvent(
	db: Db,
	event: ResendEvent,
): Promise<boolean> {
	const emailId = event.data?.email_id;
	if (!emailId) return true;

	const bounce = event.data?.bounce;
	if (
		event.type === "email.bounced" &&
		(!bounce?.type || bounce.type === "Permanent")
	) {
		const rows = await db
			.update(campaignRecipient)
			.set({
				status: "bounced",
				error: bounce?.message ?? "Bounced.",
			})
			.where(eq(campaignRecipient.resendId, emailId))
			.returning({ id: campaignRecipient.id });
		return rows.length > 0;
	}

	if (event.type === "email.complained") {
		const rows = await db
			.update(campaignRecipient)
			.set({ status: "complained" })
			.where(eq(campaignRecipient.resendId, emailId))
			.returning({ contactId: campaignRecipient.contactId });
		for (const row of rows) await optOut(db, row.contactId);
		return rows.length > 0;
	}
	return true;
}

export function stillSettling(event: ResendEvent, now = Date.now()) {
	return now - Date.parse(event.data?.created_at ?? "") < SETTLING_MS;
}
