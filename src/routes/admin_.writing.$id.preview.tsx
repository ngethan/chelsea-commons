import { PostPage } from "@/components/blog/post-page";
import { fetchPostById } from "@/lib/posts-server";
import { buildSeoTags } from "@/site-config";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin_/writing/$id/preview")({
	loader: async ({ params }) => {
		const { post } = await fetchPostById({ data: { id: params.id } });
		if (!post) throw redirect({ to: "/admin/writing" });
		return { post };
	},
	head: () =>
		buildSeoTags({
			title: "Preview | Chelsea Commons",
			description: "Preview.",
			path: "/admin",
			robots: "noindex, nofollow",
		}),
	component: Preview,
});

function Preview() {
	const { post } = Route.useLoaderData();
	return <PostPage post={post} />;
}
