import { db } from "@/db";
import { post } from "@/db/schema";
import { type PostDoc, excerpt } from "@/lib/post-doc";
import type { PostKind, PostVisibility } from "@/lib/post-state";
import { createTRPCContext } from "@/server/trpc/init";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { type SQL, and, desc, eq } from "drizzle-orm";

export type PublicPost = {
	id: string;
	slug: string;
	name: string;
	description: string;
	subtitle: string | null;
	visibility: PostVisibility;
	kind: PostKind;
	date: string;
	doc: PostDoc;
	isDraft: boolean;
};

export type PostSummary = Omit<PublicPost, "doc" | "subtitle" | "isDraft">;

function dateOf(row: { publishedAt: Date | null; dateLabel: string | null }) {
	if (row.dateLabel) return row.dateLabel;
	if (!row.publishedAt) return "";
	return row.publishedAt.toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	});
}

type Row = typeof post.$inferSelect;

type SummaryRow = Pick<
	Row,
	| "id"
	| "slug"
	| "name"
	| "description"
	| "visibility"
	| "kind"
	| "doc"
	| "publishedAt"
	| "dateLabel"
>;

function summary(row: SummaryRow): PostSummary {
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		description: row.description ?? excerpt(row.doc),
		visibility: row.visibility,
		kind: row.kind,
		date: dateOf(row),
	};
}

async function viewerIsOnRoster() {
	const { role } = await createTRPCContext({ headers: getRequest().headers });
	return role !== null;
}

async function readPost(where: SQL): Promise<{ post: PublicPost | null }> {
	const [row] = await db().select().from(post).where(where).limit(1);
	if (!row) return { post: null };

	if (row.status !== "published" && !(await viewerIsOnRoster())) {
		return { post: null };
	}

	return {
		post: {
			...summary(row),
			subtitle: row.subtitle,
			doc: row.doc,
			isDraft: row.status !== "published",
		},
	};
}

export const fetchPost = createServerFn({ method: "GET" })
	.inputValidator((data: { slug: string }) => data)
	.handler(({ data }) => readPost(eq(post.slug, data.slug)));

export const fetchPostById = createServerFn({ method: "GET" })
	.inputValidator((data: { id: string }) => data)
	.handler(({ data }) => readPost(eq(post.id, data.id)));

export const fetchPublicPosts = createServerFn({ method: "GET" }).handler(
	async (): Promise<{ posts: PostSummary[] }> => {
		const rows = await db()
			.select({
				id: post.id,
				slug: post.slug,
				name: post.name,
				description: post.description,
				visibility: post.visibility,
				kind: post.kind,
				doc: post.doc,
				publishedAt: post.publishedAt,
				dateLabel: post.dateLabel,
			})
			.from(post)
			.where(and(eq(post.status, "published"), eq(post.visibility, "public")))
			.orderBy(desc(post.publishedAt));

		return { posts: rows.map(summary) };
	},
);
