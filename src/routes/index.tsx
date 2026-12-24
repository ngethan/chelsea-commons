import { Link, createFileRoute } from "@tanstack/react-router";
import Lenis from "lenis";
import { useEffect } from "react";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PastEvents } from "../components/PastEvents";
import { Signature } from "../components/Signature";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { buildSeoTags, homeDescription } from "../site-config";

export const Route = createFileRoute("/")({
	head: () => ({
		...buildSeoTags({
			title: "Chelsea Commons",
			description: homeDescription,
			path: "/",
		}),
	}),
	component: App,
});

function App() {
	useEffect(() => {
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const scroll = new Lenis({
			autoRaf: true,
			lerp: 0.14,
			wheelMultiplier: 0.84,
			stopInertiaOnNavigate: true,
			prevent: (node) => node.getAttribute("role") === "dialog",
			virtualScroll: (input) => {
				if (reduced.matches || input.event.defaultPrevented) return false;
				input.deltaY = Math.max(-160, Math.min(160, input.deltaY));
				return true;
			},
		});
		return () => scroll.destroy();
	}, []);

	return (
		<div className="home relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section className="[container-type:size] relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
					<Signature />
					<span className="absolute bottom-4 left-4 md:bottom-8 md:left-10 text-[13px] md:text-sm leading-snug pointer-events-none">
						New York, NY
						<br />
						San Francisco, CA
					</span>
				</section>
				<section id="community" className="px-4 md:px-10 py-16 md:py-24">
					<p className="mx-auto text-center max-w-[24em] text-[clamp(1.9rem,3.55vw,4.5rem)] leading-[1.07] tracking-[-.03em] text-balance">
						A community of young, ambitious builders, operators, and founders in
						New York and San Francisco, born out of a house in Chelsea.{" "}
						<span className="text-neutral-500">
							We host dinners, mixers, and events.
						</span>
					</p>
					<p className="mt-9 text-lg text-center text-balance">
						Want to come to an event? Fill out our{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="interest relative inline-block link-static mx-1"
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
