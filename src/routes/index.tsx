import { Link, createFileRoute } from "@tanstack/react-router";
import { FeelSwitch } from "../components/FeelSwitch";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { Painting } from "../components/Painting";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { PhotoStrip } from "../components/PhotoStrip";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { buildSeoTags, homeDescription } from "../site-config";

export const Route = createFileRoute("/")({
	// Temporary: ?hero=b compares the painted hero with the photo ring.
	validateSearch: (search): { hero?: "b" } =>
		search.hero === "b" ? { hero: "b" } : {},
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

function Headline() {
	return (
		<h1 className="relative pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
			Ambition
			<br />
			loves<span className="hidden min-[700px]:inline"> </span>
			<br className="min-[700px]:hidden" />
			company
		</h1>
	);
}

/** The ring of photos, then the city on its own below. */
function PhotoHero() {
	return (
		<>
			<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
				<PhotoOrbit />
				<FeelSwitch />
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

/** The headline in the painting's bare sky. */
function PaintedHero() {
	return (
		<section className="relative flex flex-col justify-end min-h-[calc(var(--stable-vh,100svh)+3vw)] pt-[max(300px,38svh)] min-[700px]:min-h-[min(calc(var(--stable-vh,100svh)+3vw),78vw)] min-[700px]:pt-20">
			<div className="absolute inset-x-0 top-[max(84px,11svh)] z-1">
				<Headline />
			</div>
			<Painting name="city" />
		</section>
	);
}

function App() {
	const painted = Route.useSearch().hero === "b";
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				{painted ? <PaintedHero /> : <PhotoHero />}
				<section id="community" className="px-4 md:px-10 py-24 md:py-40">
					<p className="max-w-[27em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty">
						A community of young, ambitious builders, operators, and founders in
						New York and San Francisco, born out of a house in Chelsea.{" "}
						<span className="text-neutral-500">
							We host dinners, mixers, and events.
						</span>
					</p>
					<p className="mt-10 text-lg">
						Want to come to an event? Fill out our{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="underline underline-offset-4"
						>
							interest form
						</Link>
						!
					</p>
				</section>
				{painted && <PhotoStrip />}
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
