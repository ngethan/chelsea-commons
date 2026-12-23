import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { PageTitle } from "../components/PageTitle";
import { PhotoStrip } from "../components/PhotoStrip";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/$")({
	loader: () => {
		throw notFound();
	},
	head: () =>
		buildSeoTags({
			title: "404 - Page Not Found | Chelsea Commons",
			description: "The page you're looking for doesn't exist.",
			path: "/404",
			robots: "noindex, nofollow",
		}),
	notFoundComponent: NotFound,
});

function NotFound() {
	return (
		<div className="min-h-svh flex flex-col overflow-hidden">
			<Navbar />
			<main className="flex-1 flex flex-col justify-between gap-14 pt-14 md:pt-20 pb-8 md:pb-14">
				<div className="px-4 md:px-10">
					<PageTitle className="max-w-[9em]">
						Nothing at this address.
					</PageTitle>
					<p className="mt-8 md:mt-10 text-lg">
						404. The page you're looking for doesn't exist or has moved.{" "}
						<Link
							to="/"
							className="link-static underline underline-offset-4 whitespace-nowrap"
						>
							Back to home
						</Link>
					</p>
				</div>
				<PhotoStrip />
			</main>
		</div>
	);
}
