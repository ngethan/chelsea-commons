import { Link, createFileRoute } from "@tanstack/react-router";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { useCalmScroll } from "../lib/calm-scroll";
import { useReached } from "../lib/reached";
import { buildSeoTags, homeDescription } from "../site-config";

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

function Headline() {
	return (
		<>
			Ambition
			<br />
			loves<span className="hidden min-[700px]:inline"> </span>
			<br className="min-[700px]:hidden" />
			company
		</>
	);
}

function App() {
	useCalmScroll();
	const statement = useReached<HTMLParagraphElement>();
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
					<PhotoOrbit />
					<h1 className="relative isolate pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
						{(["red", "blue"] as const).map((ink) => (
							<span
								key={ink}
								aria-hidden="true"
								className={`headline-plate headline-${ink}`}
							>
								<Headline />
							</span>
						))}
						<span data-words className="relative">
							<Headline />
						</span>
					</h1>
					<span className="orbit-cue absolute bottom-4 left-4 md:bottom-8 md:left-10 text-[13px] md:text-sm leading-snug pointer-events-none">
						New York, NY
						<br />
						San Francisco, CA
					</span>
				</section>
				<section id="community" className="px-4 md:px-10 py-24 md:py-40">
					<p
						ref={statement}
						className="registers max-w-[27em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty"
					>
						A community of young, ambitious builders, operators, and founders in
						New York and San Francisco, born out of a house in Chelsea.{" "}
						<span className="text-ink-blue">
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
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
