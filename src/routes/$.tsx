import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { PageTitle } from "../components/PageTitle";
import { Painting } from "../components/Painting";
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
		<div className="min-h-svh">
			<Navbar />
			<main className="pb-14">
				<Painting
					name="bay"
					sizes="(width < 700px) 100vw, 62vw"
					className="min-[700px]:w-[62%]"
				/>
				<div className="px-4 md:px-10 pt-10 md:pt-12">
					<PageTitle className="max-w-[9em]">Nothing happened here.</PageTitle>
					<p className="mt-8 md:mt-10 text-lg">
						404. The page you're looking for doesn't exist or has moved. See
						what did happen at{" "}
						<Link
							to="/events"
							className="link-static underline underline-offset-4 whitespace-nowrap"
						>
							past events
						</Link>
						, or go{" "}
						<Link
							to="/"
							className="link-static underline underline-offset-4 whitespace-nowrap"
						>
							back to home
						</Link>
					</p>
				</div>
			</main>
		</div>
	);
}
