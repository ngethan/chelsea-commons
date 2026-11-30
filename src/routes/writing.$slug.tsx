import { PostPage } from "@/components/blog/post-page";
import { fetchPost } from "@/lib/posts-server";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/writing/$slug")({
	loader: async ({ params }) => {
		const { post } = await fetchPost({ data: { slug: params.slug } });
		if (!post) throw notFound();
		return { post };
	},
	head: ({ loaderData }) => {
		const post = loaderData?.post;
		return buildSeoTags({
			title: `${post?.name || "Not found"} | Chelsea Commons`,
			description: post?.description || "Not found.",
			path: `/writing/${post?.slug || ""}`,
			robots:
				post && post.visibility === "public" && !post.isDraft
					? "index, follow"
					: "noindex, nofollow",
		});
	},
	notFoundComponent: NotFound,
	component: BlogPost,
});

function NotFound() {
	return (
		<div className="relative z-10 min-h-svh text-muted-foreground">
			<div className="mx-auto max-w-2xl px-6 py-12 text-center md:py-24">
				<h1 className="mb-4 text-2xl">Post not found</h1>
				<Link
					to="/writing"
					className="text-muted-foreground hover:text-foreground"
				>
					← Back to writing
				</Link>
			</div>
		</div>
	);
}

function BlogPost() {
	const { post } = Route.useLoaderData();
	return <PostPage post={post} />;
}
