import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Footer } from "../components/Footer";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PhotoOrbit } from "../components/PhotoOrbit";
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

const PAST_EVENT_PHOTOS = [
	[14, "Making pasta"],
	[10, "Boat party"],
	[28, "Stripe dinner"],
	[27, "Pizza and board games at Harvey"],
	[32, "Builders Cup"],
	[13, "Sidewalk dinner"],
] as const;

function App() {
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
					<PhotoOrbit />
					<h1 className="relative pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
						Ambition
						<br />
						<span className="orbit-company">
							<span>loves</span>
							<span className="hidden min-[700px]:inline"> </span>
							<br className="min-[700px]:hidden" />
							<span>company</span>
						</span>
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
				<section className="bg-black text-white py-14 md:py-24 px-4 md:px-10">
					<Link to="/events" className="group no-underline block">
						<div className="flex items-center justify-between mb-10">
							<h2 className="text-4xl md:text-6xl tracking-[-.045em]">
								Past events
							</h2>
							<span className="inline-flex items-center gap-1 group-hover:underline underline-offset-4">
								See all <ArrowUpRight size={18} />
							</span>
						</div>
						<div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
							{PAST_EVENT_PHOTOS.map(([id, label]) => (
								<img
									key={id}
									loading="lazy"
									src={`/orbit/${id}.webp`}
									alt={label}
									className="w-full aspect-[3/2] rounded-[5px] object-cover"
								/>
							))}
						</div>
					</Link>
					<p className="mt-8 text-lg">
						Want to host or sponsor an event with us?{" "}
						<a
							href="mailto:hey@chelseacommons.co"
							className="link-static underline underline-offset-4"
						>
							hey@chelseacommons.co
						</a>
					</p>
				</section>
			</main>
			<Footer />
		</div>
	);
}
