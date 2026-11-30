import { createHash } from "node:crypto";
import type { Db } from "@/db";
import { organization } from "@/db/schema";
import type { OrganizationKind } from "@/lib/organization-kind";
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import {
	CURATED,
	type CuratedLogo,
	curatedFor,
	curatedKey,
} from "./curated-logos";
import { type Icon, findIcon } from "./find-icon";
import { MAX_IMAGE, MIN_SMALL_SIDE, imageSize, usable } from "./image-size";
import { treatIcon } from "./logo-treatment";
import { safeGet } from "./safe-fetch";
import { bucketFromEnv, putObject, storageConfigured } from "./storage";

export const NO_LOGO = {
	logoUrl: null,
	logoStyle: null,
	logoOriginalUrl: null,
} as const;

const ROW = {
	id: organization.id,
	name: organization.name,
	aliases: organization.aliases,
	kind: organization.kind,
	domain: organization.domain,
	logoOriginalUrl: organization.logoOriginalUrl,
};

type LogoRow = {
	id: string;
	name: string;
	aliases: string[];
	kind: OrganizationKind;
	domain: string | null;
	logoOriginalUrl: string | null;
};

const needsLogo = (again: boolean) =>
	again ? undefined : isNull(organization.logoUrl);

export async function fillLogos(
	db: Db,
	ids: string[],
	{ budgetMs = 20_000, concurrency = 6, again = false } = {},
): Promise<number> {
	if (!storageConfigured() || ids.length === 0) return 0;
	const budget = AbortSignal.timeout(budgetMs);
	try {
		const rows = await db
			.select(ROW)
			.from(organization)
			.where(and(inArray(organization.id, ids), needsLogo(again)));
		let stored = 0;
		const queue = [...rows];
		await Promise.all(
			Array.from({ length: concurrency }, async () => {
				for (
					let row = queue.shift();
					row && !budget.aborted;
					row = queue.shift()
				)
					if (await storeLogo(db, row, budget)) stored++;
			}),
		);
		return stored;
	} catch (err) {
		console.error("[logos] fill failed", err);
		return 0;
	}
}

export async function storeBlob(
	bytes: Uint8Array,
	type: string,
	ext: string,
	budget?: AbortSignal,
	folder = "logos",
) {
	const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
	return putObject(`${folder}/${hash}.${ext}`, bytes, type, { signal: budget });
}

const isStored = (url: string) => {
	const bucket = bucketFromEnv();
	return Boolean(bucket && url.startsWith(`${bucket.publicUrl}/`));
};

async function readOriginal(
	url: string,
	budget: AbortSignal,
): Promise<Icon | null> {
	const got = await safeGet(url, MAX_IMAGE, budget);
	const picture = got ? imageSize(got.bytes) : null;
	return got && picture
		? { bytes: got.bytes, picture, treated: treatIcon(got.bytes, picture.type) }
		: null;
}

async function storeLogo(
	db: Db,
	found: LogoRow,
	budget: AbortSignal,
): Promise<boolean> {
	let row = found;
	try {
		const chosen = curatedFor(row);
		if (!row.domain && chosen?.domain) {
			await db
				.update(organization)
				.set({ domain: chosen.domain })
				.where(and(eq(organization.id, row.id), isNull(organization.domain)));
			row = { ...row, domain: chosen.domain };
		}
		const originalUrl = chosen?.original ?? row.logoOriginalUrl;
		const read = originalUrl ? await readOriginal(originalUrl, budget) : null;
		const icon =
			read ??
			(!chosen?.original && row.domain
				? await findIcon(row.domain, budget)
				: null);
		if (!icon) return false;
		const kept =
			read && originalUrl && isStored(originalUrl)
				? originalUrl
				: await storeBlob(
						icon.bytes,
						icon.picture.type,
						icon.picture.ext,
						budget,
					);
		return await showLogo(db, row, kept, icon, budget);
	} catch (err) {
		console.error("[logos] store failed", row.domain, err);
		return false;
	}
}

async function showLogo(
	db: Db,
	row: LogoRow,
	originalUrl: string,
	{ bytes, treated }: Icon,
	budget: AbortSignal,
) {
	const shown =
		treated.bytes === bytes
			? originalUrl
			: await storeBlob(treated.bytes, treated.type, "png", budget);
	const written = await db
		.update(organization)
		.set({
			logoUrl: shown,
			logoStyle: treated.style,
			logoOriginalUrl: originalUrl,
		})
		.where(
			and(
				eq(organization.id, row.id),
				row.domain
					? eq(organization.domain, row.domain)
					: isNull(organization.domain),
			),
		)
		.returning({ id: organization.id });
	return written.length > 0;
}

function squarePicture(bytes: Uint8Array) {
	const picture = imageSize(bytes);
	if (!usable(picture, MIN_SMALL_SIDE))
		throw new Error(`not a square image of at least ${MIN_SMALL_SIDE}px`);
	return picture;
}

export async function adoptLogo(
	db: Db,
	id: string,
	bytes: Uint8Array,
	domain?: string,
): Promise<boolean> {
	const picture = squarePicture(bytes);
	const [found] = await db
		.select(ROW)
		.from(organization)
		.where(eq(organization.id, id));
	if (!found) throw new Error(`no organization ${id}`);
	const row = { ...found, domain: domain ?? found.domain };
	if (row.domain !== found.domain)
		await db
			.update(organization)
			.set({ domain: row.domain })
			.where(eq(organization.id, id));
	const budget = AbortSignal.timeout(20_000);
	const original = await storeBlob(bytes, picture.type, picture.ext, budget);
	return showLogo(
		db,
		row,
		original,
		{ bytes, picture, treated: treatIcon(bytes, picture.type) },
		budget,
	);
}

export async function curateLogo(
	db: Db,
	id: string,
	bytes: Uint8Array | null,
	domain?: string,
): Promise<{ entry: CuratedLogo; stored: boolean }> {
	const [row] = await db
		.select(ROW)
		.from(organization)
		.where(eq(organization.id, id));
	if (!row) throw new Error(`no organization ${id}`);
	let original: string | undefined;
	if (bytes) {
		const picture = squarePicture(bytes);
		original = await storeBlob(bytes, picture.type, picture.ext);
	}
	const site = domain ?? row.domain;
	const entry: CuratedLogo = {
		name: row.name,
		kind: row.kind,
		...(site ? { domain: site } : {}),
		...(original ? { original } : {}),
	};
	for (const name of [row.name, ...row.aliases])
		CURATED.delete(curatedKey(row.kind, name));
	CURATED.set(curatedKey(row.kind, row.name), entry);
	await db
		.update(organization)
		.set({ domain: site, ...NO_LOGO })
		.where(eq(organization.id, id));
	return { entry, stored: (await fillLogos(db, [id])) > 0 };
}

export async function missingLogos(
	db: Db,
	after: string | null,
	limit: number,
	again = false,
) {
	const rows = await db
		.select({ id: organization.id })
		.from(organization)
		.where(
			and(needsLogo(again), after ? gt(organization.id, after) : undefined),
		)
		.orderBy(asc(organization.id))
		.limit(limit);
	return rows.map((r) => r.id);
}
