import { Link, createFileRoute } from "@tanstack/react-router";
import { FeelSwitch } from "../components/FeelSwitch";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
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

function App() {
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section
					data-hero
					className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip"
				>
					<PhotoOrbit />
					<FeelSwitch />
					<h1 className="relative pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
						Ambition
						<br />
						loves<span className="hidden min-[700px]:inline"> </span>
						<br className="min-[700px]:hidden" />
						company
					</h1>
					<span className="orbit-cue absolute bottom-4 left-4 md:bottom-8 md:left-10 text-[13px] md:text-sm leading-snug pointer-events-none">
						New York, NY
						<br />
						San Francisco, CA
					</span>
				</section>
				<section
					id="community"
					className="px-4 md:px-10 py-24 md:py-40 border-t border-border"
				>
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
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
