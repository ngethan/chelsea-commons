import { Link, createFileRoute } from "@tanstack/react-router";
import Lenis from "lenis";
import { useEffect, useRef } from "react";
import { ContactSheet } from "../components/ContactSheet";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PastEvents } from "../components/PastEvents";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { wheelDelta } from "../lib/glide";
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
	const home = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!home.current) return;
		const scroll = new Lenis({
			eventsTarget: home.current,
			autoRaf: true,
			lerp: 0.13,
			wheelMultiplier: 0.85,
			virtualScroll(input) {
				if (
					input.event.type !== "wheel" ||
					Math.abs(input.deltaX) > Math.abs(input.deltaY)
				)
					return false;
				input.deltaY = wheelDelta(
					input.deltaY,
					scroll.targetScroll - scroll.animatedScroll,
					innerHeight,
				);
				return true;
			},
		});
		return () => scroll.destroy();
	}, []);
	return (
		<div ref={home} className="on-film relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<ContactSheet />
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
					<p className="mt-10 text-base md:text-lg text-pretty">
						Want to come to an event? Fill out our{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="link-static whitespace-nowrap text-[var(--pencil)] underline underline-offset-4"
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
