import { type Db, runWrites } from "@/db";
import { contact, experience, profileSnapshot } from "@/db/schema";
import type { ExperienceInput } from "@/lib/experience";
import {
	PROFILE_UPDATED,
	photoOf,
	profileEntries,
	profileOf,
} from "@/lib/linkedin-profile";
import { indexPeople, reindexQuietly } from "@/server/search";
import { and, desc, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { MAX_IMAGE, imageSize } from "./image-size";
import { storeBlob } from "./logos";
import { linkEntries, recordCreated } from "./organization-names";
import { safeGet } from "./safe-fetch";
import { storageConfigured } from "./storage";
import { logActivity } from "./trpc/activity";

export type Ingested = {
	changed: boolean;
	written: number;
	created: number;
	matched: number;
	photo: boolean;
};

const NOTHING: Ingested = {
	changed: false,
	written: 0,
	created: 0,
	matched: 0,
	photo: false,
};

type Entry = Pick<
	ExperienceInput,
	"kind" | "organizationId" | "name" | "title" | "startOn" | "endOn"
>;

const keyOf = (e: Entry) =>
	JSON.stringify([
		e.kind,
		e.organizationId,
		e.name,
		e.title,
		e.startOn,
		e.endOn,
	]);

export function entryChanges(before: Entry[], after: Entry[]) {
	const left = new Map<string, number>();
	for (const e of before) left.set(keyOf(e), (left.get(keyOf(e)) ?? 0) + 1);
	let added = 0;
	for (const e of after) {
		const n = left.get(keyOf(e)) ?? 0;
		if (n > 0) left.set(keyOf(e), n - 1);
		else added++;
	}
	const removed = [...left.values()].reduce((a, b) => a + b, 0);
	return { added, removed };
}

export async function storePhoto(url: string): Promise<string | null> {
	if (!storageConfigured()) return null;
	const got = await safeGet(url, MAX_IMAGE);
	const picture = got ? imageSize(got.bytes) : null;
	if (!got || !picture || !/^image\/(jpeg|png|webp|gif)$/.test(picture.type))
		return null;
	return storeBlob(got.bytes, picture.type, picture.ext, undefined, "people");
}

export async function ingestProfile(
	db: Db,
	contactId: string,
	actorUserId: string | null = null,
): Promise<Ingested> {
	const [person] = await db
		.select({ image: contact.image })
		.from(contact)
		.where(and(eq(contact.id, contactId), isNull(contact.deletedAt)));
	const [latest] = await db
		.select({
			id: profileSnapshot.id,
			outcome: profileSnapshot.outcome,
			raw: profileSnapshot.raw,
			ingestedAt: profileSnapshot.ingestedAt,
		})
		.from(profileSnapshot)
		.where(
			and(
				eq(profileSnapshot.contactId, contactId),
				ne(profileSnapshot.outcome, "error"),
			),
		)
		.orderBy(desc(profileSnapshot.fetchedAt))
		.limit(1);
	const profile = latest ? profileOf(latest.raw.body) : null;
	const fresh = !latest?.ingestedAt;
	if (!person || !latest || !profile || (!fresh && person.image))
		return NOTHING;

	const photoUrl = photoOf(profile);
	const image = (photoUrl && (await storePhoto(photoUrl))) ?? person.image;
	const photo = image !== person.image;

	const ours = and(
		eq(experience.contactId, contactId),
		isNull(experience.cycle),
	);
	const replaced = fresh ? await db.select().from(experience).where(ours) : [];
	const linked =
		fresh && latest.outcome === "found"
			? await linkEntries(
					db,
					profileEntries(profile).map(({ entry, page }) => ({
						...entry,
						page,
					})),
					{ written: true },
				)
			: null;
	const { added, removed } = linked
		? entryChanges(replaced, linked.entries)
		: { added: 0, removed: 0 };
	const rebuild = added || removed ? linked : null;

	await runWrites(db, [
		...(rebuild
			? [
					...rebuild.writes,
					db.delete(experience).where(ours),
					db
						.update(experience)
						.set({ listed: null })
						.where(
							and(
								eq(experience.contactId, contactId),
								isNotNull(experience.listed),
							),
						),
					db
						.insert(experience)
						.values(
							rebuild.entries.map((e, listed) => ({ ...e, contactId, listed })),
						),
				]
			: []),
		...(photo
			? [
					db
						.update(contact)
						.set({ image, updatedAt: new Date() })
						.where(eq(contact.id, contactId)),
				]
			: []),
		...(fresh
			? [
					db
						.update(profileSnapshot)
						.set({ ingestedAt: new Date() })
						.where(eq(profileSnapshot.id, latest.id)),
				]
			: []),
	]);
	if (!rebuild && !photo) return NOTHING;

	const created = rebuild?.created ?? [];
	await logActivity({
		actorUserId,
		entityType: "contact",
		entityId: contactId,
		verb: PROFILE_UPDATED,
		newValue: [
			added && `${added} added`,
			removed && `${removed} removed`,
			photo && "new photo",
		]
			.filter(Boolean)
			.join(", "),
	});
	await recordCreated(db, created, actorUserId);
	await reindexQuietly(() =>
		indexPeople(
			[contactId],
			replaced.map((e) => e.organizationId),
		),
	);
	return {
		changed: true,
		written: rebuild?.entries.length ?? 0,
		created: created.length,
		matched:
			rebuild?.entries.filter(
				(e) => e.organizationId && !created.includes(e.organizationId),
			).length ?? 0,
		photo,
	};
}
