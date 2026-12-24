import { Link, createFileRoute } from "@tanstack/react-router";
import { Headline } from "../components/Headline";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { Painting } from "../components/Painting";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { readyStamp, stamp } from "../lib/stamp";
import { buildSeoTags, homeDescription } from "../site-config";

// The larger text under the hero. Still a proposal, so change it here.
const BORN =
	"Born out of a house in Chelsea, now growing in New York and San Francisco.";
const HOST = "We host dinners, mixers, and events.";

export const Route = createFileRoute("/")({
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

/** The ring of photos, then the city on its own below. */
function PhotoHero() {
	return (
		<>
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
			<Painting name="city" className="mt-16 md:mt-24" />
		</>
	);
}

function App() {
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<PhotoHero />
				<section id="community" className="px-4 md:px-10 py-24 md:py-40">
					<p className="max-w-[27em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty">
						{BORN} <span className="text-neutral-500">{HOST}</span>
					</p>
					<p className="mt-10 text-lg">
						Want to come to an event? Fill out our{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							onPointerDown={readyStamp}
							onClick={stamp}
							className="underline underline-offset-4"
						>
							interest form
						</Link>
						!
					</p>
				</section>
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
