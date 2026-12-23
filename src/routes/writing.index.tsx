import { fetchPublicPosts } from "@/lib/posts-server";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { PageTitle } from "../components/PageTitle";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { buildSeoTags } from "../site-config";

const DESCRIPTION = "Thoughts on building, technology, and design.";

export const Route = createFileRoute("/writing/")({
	head: () =>
		buildSeoTags({
			title: "Writing | Chelsea Commons",
			description: DESCRIPTION,
			path: "/writing",
		}),
	loader: async () => await fetchPublicPosts(),
	component: BlogIndex,
});

function BlogIndex() {
	const posts = Route.useLoaderData()?.posts ?? [];

	return (
		<div className="min-h-svh flex flex-col">
			<Navbar />
			<main className="flex-1 px-4 md:px-10 pt-14 md:pt-28 pb-20 md:pb-36">
				<PageTitle>Writing</PageTitle>
				<p className="mt-8 md:mt-12 max-w-[30em] text-xl md:text-3xl leading-[1.2] tracking-[-.02em] text-pretty">
					{DESCRIPTION}
				</p>

				<div className="mt-14 md:mt-24 border-t border-border">
					{posts.length === 0 && (
						<p className="py-8 text-lg text-muted-foreground">
							Nothing published yet.
						</p>
					)}
					{posts.map((post) => (
						<Link
							key={post.slug}
							to="/writing/$slug"
							params={{ slug: post.slug }}
							className="group block no-underline"
						>
							<article className="grid gap-x-10 gap-y-3 border-b border-border py-8 md:grid-cols-[2fr_1fr] md:py-10">
								<h2 className="text-3xl md:text-5xl leading-[1.05] tracking-[-.04em] text-pretty group-hover:underline decoration-1 underline-offset-[.14em]">
									{post.name}
								</h2>
								<div className="text-base leading-relaxed text-muted-foreground">
									<time>{post.date}</time>
									<p>{post.description}</p>
								</div>
							</article>
						</Link>
					))}
				</div>
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
