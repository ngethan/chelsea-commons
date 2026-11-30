import { EMBEDDING_DIMENSIONS, post } from "@/db/schema";
import type { PostDoc } from "@/lib/post-doc";
import { eq, like } from "drizzle-orm";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { RUN, describeDb, testDb } from "./test-db";
import { createCoreCaller } from "./trpc/root";

const db = testDb;

const paragraph = (text: string): PostDoc => ({
	type: "doc",
	content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

function fakeOpenAI() {
	const embedded: string[] = [];
	const realFetch = globalThis.fetch;
	vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-key");
	vi.stubGlobal(
		"fetch",
		async (input: RequestInfo | URL, init?: RequestInit) => {
			if (!String(input).startsWith("https://api.openai.com/"))
				return realFetch(input, init);
			const { input: texts } = JSON.parse(String(init?.body)) as {
				input: string[];
			};
			embedded.push(...texts);
			return Response.json({
				data: texts.map((_, index) => ({
					index,
					embedding: Array(EMBEDDING_DIMENSIONS).fill(0.01),
				})),
			});
		},
	);
	return embedded;
}

const admin = () =>
	createCoreCaller({
		headers: new Headers(),
		db: db(),
		role: "admin",
		user: {
			id: `nobody-${RUN}`,
			email: `${RUN}@example.test`,
			name: "Database test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	});

describeDb("posts (database)", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	afterAll(async () => {
		await db()
			.delete(post)
			.where(like(post.slug, `${RUN}%`));
	});

	it("re-embeds the body when an autosave sends only the document", async () => {
		const [row] = await db()
			.insert(post)
			.values({ slug: RUN, name: RUN, doc: paragraph("First draft") })
			.returning();
		const embedded = fakeOpenAI();

		await admin().posts.update({
			id: row.id,
			doc: paragraph("Dinner in March"),
		});
		const [after] = await db().select().from(post).where(eq(post.id, row.id));
		expect(after.embeddingText).toContain("Body: Dinner in March");
		expect(embedded).toHaveLength(1);

		await admin().posts.update({
			id: row.id,
			doc: paragraph("Dinner in March"),
		});
		expect(embedded).toHaveLength(1);
	});
});
