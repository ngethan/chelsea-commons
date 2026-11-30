import { TRPCError } from "@trpc/server";
import { type AnyColumn, type SQL, and, or, sql } from "drizzle-orm";
import { z } from "zod";

export type Key = {
	by: SQL | SQL.Aliased | AnyColumn;
	dir: "asc" | "desc";
	type: keyof typeof SHAPES;
};

const SHAPES = {
	text: /^/,
	bigint: /^-?\d+$/,
	uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
	timestamptz:
		/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2}){0,2}$/,
};

const PAGE_SIZE = 100;

export const pageInput = {
	cursor: z.string().max(2000).nullish(),
	limit: z.number().int().min(1).max(200).default(PAGE_SIZE),
};

export const sortInput = <K extends string>(keys: readonly [K, ...K[]]) =>
	z.object({ key: z.enum(keys), dir: z.enum(["asc", "desc"]) }).nullish();

export function ordering(keys: Key[]): SQL[] {
	return keys.map((k) => sql`${k.by} ${sql.raw(k.dir)} nulls last`);
}

const cast = (value: string, k: Key) => sql`${value}::${sql.raw(k.type)}`;

export function after(keys: Key[], at: (string | null)[]): SQL {
	const branches = keys.map((k, i) => {
		const v = at[i];
		if (v === null) return undefined;
		const equal = keys.slice(0, i).map((p, j) => {
			const w = at[j];
			return w === null ? sql`${p.by} is null` : sql`${p.by} = ${cast(w, p)}`;
		});
		const past = sql`(${k.by} ${sql.raw(k.dir === "asc" ? ">" : "<")} ${cast(v, k)} or ${k.by} is null)`;
		return and(...equal, past);
	});
	return or(...branches) ?? sql`false`;
}

export function keysOf(keys: Key[]) {
	return sql<(string | null)[]>`json_build_array(${sql.join(
		keys.map((k) => sql`(${k.by})::text`),
		sql`, `,
	)})`;
}

export function encodeCursor(at: (string | null)[]): string {
	return Buffer.from(JSON.stringify(at)).toString("base64url");
}

export function decodeCursor(cursor: string, keys: Key[]): (string | null)[] {
	let at: unknown;
	try {
		at = JSON.parse(Buffer.from(cursor, "base64url").toString());
	} catch {
		at = null;
	}
	const ok =
		Array.isArray(at) &&
		at.length === keys.length &&
		at.every(
			(v, i) =>
				v === null || (typeof v === "string" && SHAPES[keys[i].type].test(v)),
		) &&
		at[at.length - 1] !== null;
	if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: "Bad cursor." });
	return at as (string | null)[];
}

export const resume = (cursor: string | null | undefined, keys: Key[]) =>
	cursor ? after(keys, decodeCursor(cursor, keys)) : undefined;

export function pageOf<R extends { at: (string | null)[] }>(
	fetched: R[],
	limit: number,
) {
	const shown = fetched.slice(0, limit);
	const last = shown[shown.length - 1];
	return {
		rows: shown.map(({ at: _, ...row }) => row),
		nextCursor: fetched.length > limit && last ? encodeCursor(last.at) : null,
	};
}

export function contains(needle: string) {
	return `%${needle.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
