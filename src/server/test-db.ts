import { db } from "@/db";
import { describe, vi } from "vitest";
import { createCoreCaller } from "./trpc/root";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

export const describeDb = describe.skipIf(!url);

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

export const testDb = () => db();

export const RUN = `dbtest-${crypto.randomUUID().slice(0, 8)}`;

export const testCaller = () =>
	createCoreCaller({
		headers: new Headers(),
		db: db(),
		role: "member",
		user: {
			id: `nobody-${RUN}`,
			email: `${RUN}@example.test`,
			name: "Database test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	});
