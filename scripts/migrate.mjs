import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { backfill } from "./backfill.mjs";

const url = process.env.DATABASE_URL;
if (!url) {
	console.error("DATABASE_URL is not set. Expected it in .env.local.");
	process.exit(1);
}

await migrate(drizzle(neon(url)), { migrationsFolder: "./drizzle" });
console.log("Migrations applied.");
console.log("Backfilled:", await backfill(neon(url)));
