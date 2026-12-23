import { Navbar } from "@/components/Navbar";
import { PageTitle } from "@/components/PageTitle";
import { TwoCoastsFooter } from "@/components/TwoCoastsFooter";
import { PostBody, headingsOf } from "@/components/blog/post-body";
import { TableOfContents } from "@/components/blog/table-of-contents";
import { CustomToast } from "@/components/custom-toast";
import type { PublicPost } from "@/lib/posts-server";
import { siteConfig } from "@/site-config";
import { Link } from "@tanstack/react-router";
import { Link2 } from "lucide-react";
import { useMemo } from "react";
import { Toaster, toast } from "sonner";

export function PostPage({ post }: { post: PublicPost }) {
	const headings = useMemo(() => headingsOf(post.doc), [post.doc]);

	const copyLink = () => {
		navigator.clipboard.writeText(`${siteConfig.url}/writing/${post.slug}`);
		toast.custom(() => <CustomToast message="Link copied to clipboard!" />);
	};

	const draftBar = post.isDraft ? (
		<div className="sticky top-0 z-50 bg-foreground px-6 py-1.5 text-center text-background text-sm">
			Draft, visible only to you
		</div>
	) : null;

	if (post.kind === "letter" || post.visibility === "private") {
		return (
			<main className="relative z-10 min-h-svh bg-background">
				{draftBar}
				<div className="mx-auto max-w-[46rem] px-4 py-16 md:px-8 md:py-24">
					<header className="mb-12">
						<PageTitle className="text-5xl leading-none md:text-7xl">
							{post.name}
						</PageTitle>
						<p className="mt-6 text-muted-foreground">
							{post.subtitle ? `${post.subtitle} · ${post.date}` : post.date}
						</p>
					</header>

					<PostBody doc={post.doc} />
				</div>
			</main>
		);
	}

	return (
		<div className="min-h-svh">
			{draftBar}
			<Navbar />
			<main className="px-4 pt-14 pb-20 md:px-10 md:pt-28 md:pb-36">
				<article>
					<header>
						<PageTitle className="max-w-[12em] text-[clamp(3rem,7.5vw,7.5rem)] leading-[.96]">
							{post.name}
						</PageTitle>
						<div className="mt-12 flex items-center justify-between gap-4 border-border border-t pt-5 md:mt-20">
							<time className="text-muted-foreground">{post.date}</time>
							<div className="flex items-center gap-1">
								<a
									href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.name)}&url=${encodeURIComponent(`${siteConfig.url}/writing/${post.slug}`)}`}
									target="_blank"
									rel="noopener noreferrer"
									className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
								>
									<span className="sr-only">Share on Twitter</span>
									<svg
										className="h-4 w-4"
										fill="currentColor"
										viewBox="0 0 24 24"
										aria-hidden="true"
									>
										<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
									</svg>
								</a>
								<a
									href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${siteConfig.url}/writing/${post.slug}`)}`}
									target="_blank"
									rel="noopener noreferrer"
									className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
								>
									<span className="sr-only">Share on LinkedIn</span>
									<svg
										className="h-4 w-4"
										fill="currentColor"
										viewBox="0 0 24 24"
										aria-hidden="true"
									>
										<path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
									</svg>
								</a>
								<button
									type="button"
									onClick={copyLink}
									className="cursor-pointer rounded-full p-2 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
									title="Copy link"
								>
									<Link2 className="h-4 w-4" />
								</button>
							</div>
						</div>
					</header>

					<div className="mt-10 grid gap-10 md:mt-16 md:grid-cols-[1fr_2fr]">
						<TableOfContents headings={headings} />
						<div className="max-w-[42rem] md:col-start-2">
							<PostBody doc={post.doc} />
							<p className="mt-16 text-lg">
								<Link
									to="/writing"
									className="link-static underline underline-offset-4"
								>
									Back to writing
								</Link>
							</p>
						</div>
					</div>
				</article>
			</main>
			<TwoCoastsFooter />
			<Toaster position="bottom-center" />
		</div>
	);
}
