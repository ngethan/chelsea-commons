import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { link, linkEvent, post } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function newRef(length = 8) {
	const bytes = randomBytes(length);
	let out = "";
	for (let i = 0; i < length; i++) {
		out += ALPHABET[bytes[i] % ALPHABET.length];
	}
	return out;
}

function clientIp(request: Request) {
	return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

export async function resolveRef(ref: string): Promise<string | null> {
	if (!ref) return null;
	try {
		const rows = await db()
			.select({ slug: post.slug })
			.from(link)
			.innerJoin(post, eq(post.id, link.postId))
			.where(and(eq(link.ref, ref), isNull(link.revokedAt)))
			.limit(1);
		return rows[0]?.slug ?? null;
	} catch (err) {
		console.error("[tracking] failed to resolve link", err);
		return null;
	}
}

export async function recordClick(ref: string, request: Request) {
	await db()
		.insert(linkEvent)
		.values({
			ref,
			kind: "click",
			userAgent: request.headers.get("user-agent"),
			ip: clientIp(request),
		})
		.catch((err) => console.error("[tracking] failed to record click", err));
}
