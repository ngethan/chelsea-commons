import { neon } from "@neondatabase/serverless";
import type { BatchItem } from "drizzle-orm/batch";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Db = ReturnType<typeof create>;

function create() {
	const url = process.env.DATABASE_URL;
	if (!url) {
		throw new Error("DATABASE_URL is not set");
	}
	return drizzle(neon(url), { schema, casing: "snake_case" });
}

let client: Db | null = null;

export function db(): Db {
	if (!client) {
		client = create();
	}
	return client;
}

export type Write = BatchItem<"pg">;

export async function runWrites(db: Db, writes: Write[]) {
	const [first, ...rest] = writes;
	if (first) await db.batch([first, ...rest]);
}

export function violates(err: unknown, constraint: string): boolean {
	for (let e = err; e instanceof Error; e = e.cause) {
		if ((e as { constraint?: string }).constraint === constraint) return true;
	}
	return false;
}

export { schema };
