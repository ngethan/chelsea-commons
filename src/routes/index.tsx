import { createFileRoute } from "@tanstack/react-router";
import { Intro } from "../components/Intro";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { usePageGlide } from "../hooks/use-page-glide";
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
		<div ref={usePageGlide<HTMLDivElement>()} className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
					<PhotoOrbit />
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
				<Intro />
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
