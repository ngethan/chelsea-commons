import { Link, createFileRoute } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { PageTitle } from "../components/PageTitle";
import { PhotoStrip } from "../components/PhotoStrip";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { getDisplayEvents, isUpcoming, useToday } from "../lib/lumaEvents";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/about")({
	head: () =>
		buildSeoTags({
			title: "Who we are - Chelsea Commons",
			description: "Learn more about why we're building Chelsea Commons.",
			path: "/about",
		}),
	component: WhoWeAre,
});

// Counted once from the first summer cohort's profiles, which this page used to
// show: 12 people, the distinct schools they attended and the distinct
// companies they worked at that summer.
const COHORT_STATS = [
	{ value: 12, label: "residents in our first summer cohort" },
	{ value: 10, label: "schools they came from" },
	{ value: 10, label: "companies they worked at that summer" },
];

// From the same profiles. Each group had at least two people in it, so that no
// line describes one person.
const COHORT_GROUPS =
	"Stanford students, Ramp interns, researchers, software engineers, banking and private equity interns, and startup founders.";

function WhoWeAre() {
	const today = useToday();
	const eventsHosted = getDisplayEvents().filter(
		(event) => !isUpcoming(event, today),
	).length;
	const stats = [
		...COHORT_STATS,
		{ value: eventsHosted, label: "events hosted" },
	];

	return (
		<div className="relative">
			<Navbar />
			<main>
				<div className="px-4 md:px-10 pt-14 md:pt-28 pb-14 md:pb-24">
					<PageTitle>Who we are</PageTitle>
					<p className="mt-12 md:mt-24 max-w-[27em] text-[clamp(1.75rem,3.6vw,4.25rem)] leading-[1.1] tracking-[-.03em] text-pretty">
						A new cohort every season.{" "}
						<span className="text-neutral-500">
							Each season, Chelsea Commons brings a new batch of ambitious
							builders, operators, and founders to live together in Chelsea and
							anchor a growing community across New York.
						</span>
					</p>
				</div>

				<PhotoStrip />

				<section
					aria-label="Our first cohort"
					className="mt-14 md:mt-24 bg-black text-white px-4 md:px-10 py-14 md:py-28"
				>
					<p className="mb-16 md:mb-32 max-w-[16em] text-[clamp(2.5rem,6.6vw,7.5rem)] leading-[1.02] tracking-[-.045em] text-pretty">
						<span className="text-neutral-400">
							Our first cohort brought together
						</span>{" "}
						{COHORT_GROUPS}
					</p>
					<dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-12">
						{stats.map((stat) => (
							<div
								key={stat.label}
								className="flex flex-col-reverse justify-end gap-3 md:gap-5"
							>
								<dt className="max-w-[13em] text-balance text-base md:text-lg leading-snug">
									{stat.label}
								</dt>
								<dd className="text-[clamp(4rem,8vw,8.5rem)] leading-[.8] tracking-[-.06em] tabular-nums">
									{stat.value}
								</dd>
							</div>
						))}
					</dl>
				</section>

				<section className="px-4 md:px-10 py-20 md:py-36">
					<p className="max-w-[27em] text-[clamp(1.75rem,3.6vw,4.25rem)] leading-[1.1] tracking-[-.03em] text-pretty">
						We're backed by a unicorn founder and a Warp executive.{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="link-static underline decoration-1 underline-offset-[.14em]"
						>
							Sign up
						</Link>{" "}
						for our seasonal events and mixers.
					</p>
					<p className="mt-10 text-lg">
						Reach us at{" "}
						<a
							href="mailto:hey@chelseacommons.co"
							className="link-static underline underline-offset-4"
						>
							hey@chelseacommons.co
						</a>
						.
					</p>
				</section>
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
