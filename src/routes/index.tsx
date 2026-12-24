import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FeelSwitch } from "../components/FeelSwitch";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { Painting } from "../components/Painting";
import { PastEvents } from "../components/PastEvents";
import { PhotoOrbit } from "../components/PhotoOrbit";
import { PhotoStrip } from "../components/PhotoStrip";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { cn } from "../lib/utils";
import { buildSeoTags, homeDescription } from "../site-config";

export const Route = createFileRoute("/")({
	// Temporary: three places for the city, to choose between.
	validateSearch: (search): { hero?: "b" | "c" } =>
		search.hero === "b" || search.hero === "c" ? { hero: search.hero } : {},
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

function PhotoHero() {
	return (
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

/** Temporary, with the hero search parameter. Never shows on the real site. */
function LayoutSwitch({ layout }: { layout: "a" | "b" | "c" }) {
	const [shown, setShown] = useState(false);
	useEffect(() => {
		setShown(!location.hostname.endsWith("chelseacommons.co"));
	}, []);
	if (!shown) return null;
	return (
		<nav
			aria-label="Layouts to compare"
			className="fixed right-3 bottom-14 z-20 flex items-center gap-0.5 rounded-full border border-border bg-white p-1 text-xs"
		>
			<span className="px-2">Layout</span>
			{(["a", "b", "c"] as const).map((name) => (
				<Link
					key={name}
					to="/"
					search={name === "a" ? {} : { hero: name }}
					activeOptions={{ exact: true }}
					data-on={layout === name || undefined}
					className="grid size-7 place-items-center rounded-full uppercase no-underline data-on:bg-black data-on:text-white"
				>
					{name}
				</Link>
			))}
		</nav>
	);
}

function App() {
	const layout = Route.useSearch().hero ?? "a";
	const under = layout === "c";
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				{layout === "b" ? <PaintedHero /> : <PhotoHero />}
				{layout === "a" && <Painting name="city" className="mt-16 md:mt-24" />}
				<section
					id="community"
					className={cn(
						"px-4 md:px-10 py-24 md:py-40",
						// The words sit in the painting's sky, beside its tallest tower.
						under && "relative z-1 pt-20 pb-10 md:pt-24 md:pb-14 lg:pb-0",
					)}
				>
					<p
						className={cn(
							"max-w-[27em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty",
							under && "lg:max-w-[18em]",
						)}
					>
						A community of young, ambitious builders, operators, and founders in
						New York and San Francisco, born out of a house in Chelsea.{" "}
						<span className={cn("text-neutral-500", under && "lg:block")}>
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
				{layout === "b" && <PhotoStrip />}
				{under ? (
					<>
						<Painting name="rise" className="lg:-mt-[min(13.5vw,19vw-72px)]" />
						<div className="pt-20 pb-8 md:pt-36 md:pb-14">
							<LogoMarquee
								label="In partnership with"
								logos={PARTNERS}
								overlay
							/>
						</div>
					</>
				) : (
					<LogoMarquee label="In partnership with" logos={PARTNERS} />
				)}
				<PastEvents />
			</main>
			<TwoCoastsFooter />
			<LayoutSwitch layout={layout} />
		</div>
	);
}
