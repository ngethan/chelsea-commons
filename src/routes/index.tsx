import { Link, createFileRoute } from "@tanstack/react-router";
import { Headline } from "../components/Headline";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { Painting } from "../components/Painting";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { todayInNewYork, useNewYorkToday } from "../lib/lumaEvents";
import { readyStamp, stamp } from "../lib/stamp";
import { buildSeoTags, homeDescription } from "../site-config";

// The larger text under the hero. Still a proposal, so change it here.
const BORN =
	"Born out of a house in Chelsea, now growing in New York and San\u00a0Francisco.";
const HOST = "We host dinners, mixers, and events.";

export const Route = createFileRoute("/")({
	// Rendered on request, so a visitor's page already knows which events are still
	// to come. It is served from the cache and refreshed behind the visitor.
	loader: () => ({ today: todayInNewYork() }),
	headers: () => ({
		"cache-control":
			"public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
	}),
	head: () => ({
		...buildSeoTags({
			title: "Chelsea Commons",
			description: homeDescription,
			path: "/",
		}),
		styles: [{ children: "#loading-screen{display:none}" }],
	}),
	component: App,
});

function App() {
	const today = useNewYorkToday(Route.useLoaderData().today);
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section
					data-hero
					className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip"
				>
					<PhotoOrbit />
					<Headline />
					<span className="orbit-cue absolute bottom-4 left-4 md:bottom-8 md:left-10 text-[13px] md:text-sm leading-snug pointer-events-none">
						New York, NY
						<br />
						San Francisco, CA
					</span>
				</section>
				{/* The words sit in the painting's sky, beside its tallest tower. */}
				<section
					id="community"
					className="relative z-1 px-4 md:px-10 pt-20 pb-10 md:pt-24 md:pb-14 lg:pb-0"
				>
					<p className="max-w-[27em] lg:max-w-[18em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty">
						{BORN} <span className="block text-neutral-500">{HOST}</span>
					</p>
					<p className="mt-10 text-lg">
						Want to come to an event? Fill out our{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							onPointerDown={readyStamp}
							onClick={stamp}
							className="relative whitespace-nowrap underline underline-offset-4"
						>
							interest form
						</Link>
						!
					</p>
				</section>
				<Painting name="rise" className="lg:-mt-[min(13.5vw,19vw-72px)]" />
				<div className="pt-10 pb-8 md:pb-14">
					<LogoMarquee label="In partnership with" logos={PARTNERS} overlay />
				</div>
				<PastEvents today={today} />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
