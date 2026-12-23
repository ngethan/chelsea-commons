import { PostPage } from "@/components/blog/post-page";
import { fetchPost } from "@/lib/posts-server";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { PageTitle } from "../components/PageTitle";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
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
		<div className="min-h-svh flex flex-col">
			<Navbar />
			<main className="flex-1 px-4 md:px-10 pt-14 md:pt-28 pb-20 md:pb-36">
				<PageTitle>Post not found</PageTitle>
				<p className="mt-8 text-lg">
					<Link
						to="/writing"
						className="link-static underline underline-offset-4"
					>
						Back to writing
					</Link>
				</p>
			</main>
			<TwoCoastsFooter />
		</div>
	);
}

function BlogPost() {
	const { post } = Route.useLoaderData();
	return <PostPage post={post} />;
}
