import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Ends, useGlide } from "../hooks/use-glide";
import { cn } from "../lib/utils";

// Files in public/intro. The first of each stays up until the page scrolls.
const PICTURES = {
	wide: ["liberty", "faces", "room"],
	big: ["table", "pasta", "poker"],
};
const SLOTS = Object.keys(PICTURES);
// One picture changes for each of these many pixels scrolled, but never sooner
// than this many milliseconds after the last one.
const TURN_EVERY = 220;
const TURN_REST = 300;

/** Counts up while the section is on screen and the page scrolls. */
function useTurns() {
	const section = useRef<HTMLElement>(null);
	const [turns, setTurns] = useState(0);
	useEffect(() => {
		const root = section.current;
		if (!root) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let from = 0;
		let travelled = 0;
		let turned = 0;
		function scroll() {
			travelled += Math.abs(scrollY - from);
			from = scrollY;
			const now = performance.now();
			if (reduced.matches || travelled < TURN_EVERY || now - turned < TURN_REST)
				return;
			travelled = 0;
			turned = now;
			setTurns((n) => n + 1);
		}
		const watching = new IntersectionObserver(([entry]) => {
			from = scrollY;
			if (entry.isIntersecting)
				window.addEventListener("scroll", scroll, { passive: true });
			else window.removeEventListener("scroll", scroll);
		});
		watching.observe(root);
		return () => {
			watching.disconnect();
			window.removeEventListener("scroll", scroll);
		};
	}, []);
	return [section, turns] as const;
}

// Shares of the section's width, small enough to keep every line inside it.
const leftward: Ends = (box) => [
	box.clientWidth * 0.05,
	box.clientWidth * -0.01,
];
const rightward: Ends = (box) => [0, box.clientWidth * 0.06];

/** One line of the statement. It cuts in word by word as it comes into view. */
function Line({
	right = false,
	className,
	children,
}: { right?: boolean; className: string; children: ReactNode }) {
	const line = useGlide<HTMLSpanElement>(right ? rightward : leftward);
	useEffect(() => {
		const root = line.current;
		if (!root) return;
		const watching = new IntersectionObserver(
			([entry]) => {
				const { intersectionRatio: seen, boundingClientRect: box } = entry;
				if (seen >= 0.6 || box.top < innerHeight / 2) root.dataset.cut = "in";
				// Only a line that has gone back below the screen cuts in again.
				else if (!seen) root.dataset.cut = "out";
			},
			{ rootMargin: "0px 0px -8% 0px", threshold: [0, 0.6] },
		);
		watching.observe(root);
		return () => watching.disconnect();
	}, [line]);
	return (
		<span ref={line} className="intro-line block">
			<span className={cn("block w-fit whitespace-nowrap", className)}>
				{children}
			</span>
		</span>
	);
}

/** Words that move as one piece, with a picture before them or a place after. */
function Piece({
	picture,
	turns = 0,
	place,
	className,
	children,
}: {
	picture?: keyof typeof PICTURES;
	turns?: number;
	place?: string[];
	className?: string;
	children: ReactNode;
}) {
	const names = picture ? PICTURES[picture] : [];
	const shown = Math.floor(
		(turns + SLOTS.indexOf(picture ?? "")) / SLOTS.length,
	);
	return (
		<span
			className={cn(
				"intro-piece relative inline-block",
				picture && `intro-${picture}`,
				className,
			)}
		>
			{picture && (
				<span className="intro-picture">
					{names.map((name, i) => (
						<img
							key={name}
							src={`/intro/${name}.webp`}
							alt=""
							loading="lazy"
							className={cn(
								"absolute inset-0 size-full object-cover",
								i !== shown % names.length && "invisible",
							)}
						/>
					))}
				</span>
			)}
			{children}
			{place && (
				<span className="intro-place">
					{place[0]}
					<br />
					{place[1]}
				</span>
			)}
		</span>
	);
}

export function Intro() {
	const [section, turns] = useTurns();
	const br = <span className="block md:hidden" />;
	return (
		<section
			ref={section}
			id="community"
			className="overflow-clip border-t border-border px-4 py-24 md:px-10 md:py-40"
		>
			{/* Screen readers and find in page get the sentence in one piece. */}
			<p className="sr-only">
				A community of young, ambitious builders, operators, and founders in New
				York and San Francisco, born out of a house in Chelsea.
			</p>
			<p aria-hidden="true" className="intro-statement">
				<Line className="ml-[.1em] md:ml-[1.5em]">
					<Piece>A</Piece> <Piece>community</Piece>
				</Line>{" "}
				<Line right className="ml-0">
					<Piece>of</Piece> <Piece className="text-[#0652de]">young,</Piece>{" "}
					{br}
					<Piece className="text-[#0652de] max-md:ml-[.9em]">ambitious</Piece>
				</Line>{" "}
				<Line className="md:ml-[2.3em]">
					<Piece>builders,</Piece> {br}
					<Piece className="max-md:ml-[.6em]">operators,</Piece>
				</Line>{" "}
				<Line right className="md:ml-[.4em]">
					<Piece>and</Piece> <Piece>founders</Piece>
				</Line>{" "}
				<Line className="md:ml-[1.7em]">
					<Piece>in</Piece> <Piece>New</Piece> {br}
					<Piece
						picture="wide"
						turns={turns}
						place={["New York,", "USA"]}
						className="max-md:ml-[.4em]"
					>
						York
					</Piece>
				</Line>{" "}
				<Line right className="ml-0">
					<Piece>and</Piece> <Piece>San</Piece> {br}
					<Piece className="max-md:ml-[.7em]" place={["California,", "USA"]}>
						Francisco,
					</Piece>
				</Line>{" "}
				<Line className="md:ml-[1.2em]">
					<Piece>born</Piece> {br}
					<Piece picture="big" turns={turns} className="max-md:ml-[.5em]">
						out
					</Piece>{" "}
					<Piece>of</Piece>
				</Line>{" "}
				<Line right className="md:ml-[.5em]">
					<Piece>a</Piece> <Piece>house</Piece> {br}
					<Piece className="max-md:ml-[.15em]">in</Piece>{" "}
					<Piece place={["Manhattan,", "New York"]}>Chelsea.</Piece>
				</Line>
			</p>
			<div className="mt-16 md:mt-24 md:ml-[50%]">
				<p className="text-[clamp(1.5rem,2.6vw,3rem)] leading-[1.1] tracking-[-.03em]">
					We host dinners, mixers, and events.
				</p>
				<p className="mt-5 text-lg">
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
			</div>
		</section>
	);
}
