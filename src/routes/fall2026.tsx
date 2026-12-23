import { Link, createFileRoute } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CityDitherPlate, loadCityImage } from "../components/CityDitherPlate";
import { FitText } from "../components/FitText";
import { Navbar } from "../components/Navbar";
import { Button } from "../components/ui/button";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/fall2026")({
	head: () => {
		const seo = buildSeoTags({
			title: "Fall 2026",
			description:
				"Chelsea Commons is in six cities this fall: New York, Boston, San Francisco, Los Angeles, Austin, and Atlanta.",
			path: "/fall2026",
		});
		return {
			...seo,
			links: [
				...seo.links,
				{
					rel: "preload",
					as: "image",
					href: "/assets/cities/new-york.jpg",
					fetchpriority: "high",
				},
			],
			styles: [
				{
					children:
						"html,body{background-color:#000000!important}#loading-screen{background-color:#000000!important}",
				},
			],
		};
	},
	component: Fall2026,
});

type City = {
	name: string;
	state: string;
	slug: string;
	focusX: number;
	focusY: number;
};

const CITIES: City[] = [
	{
		name: "New York",
		state: "NY",
		slug: "new-york",
		focusX: 0.68,
		focusY: 0.45,
	},
	{ name: "Boston", state: "MA", slug: "boston", focusX: 0.32, focusY: 0.5 },
	{
		name: "San Francisco",
		state: "CA",
		slug: "san-francisco",
		focusX: 0.31,
		focusY: 0.42,
	},
	{
		name: "Los Angeles",
		state: "CA",
		slug: "los-angeles",
		focusX: 0.55,
		focusY: 0.42,
	},
	{ name: "Austin", state: "TX", slug: "austin", focusX: 0.56, focusY: 0.45 },
	{ name: "Atlanta", state: "GA", slug: "atlanta", focusX: 0.52, focusY: 0.4 },
];

const cityImage = (city: City) => `/assets/cities/${city.slug}.jpg`;

const LINE_BELOW_HEADER = 0.32;

const activeLine = (headerBottom: number) =>
	headerBottom + (window.innerHeight - headerBottom) * LINE_BELOW_HEADER;

function usePrefersReducedMotion() {
	const [reduced, setReduced] = useState(false);

	useEffect(() => {
		const query = window.matchMedia("(prefers-reduced-motion: reduce)");
		const sync = () => setReduced(query.matches);
		sync();
		query.addEventListener("change", sync);
		return () => query.removeEventListener("change", sync);
	}, []);

	return reduced;
}

function CityBackdrop({ index }: { index: number }) {
	const reduced = usePrefersReducedMotion();
	const [plate, setPlate] = useState<{
		slots: [number, number];
		active: 0 | 1;
	}>({ slots: [0, 0], active: 0 });

	useEffect(() => {
		const timer = setTimeout(() => {
			for (const city of CITIES) loadCityImage(cityImage(city));
		}, 200);
		return () => clearTimeout(timer);
	}, []);

	useEffect(() => {
		let cancelled = false;
		loadCityImage(cityImage(CITIES[index])).then(() => {
			if (cancelled) return;
			setPlate((prev) => {
				if (prev.slots[prev.active] === index) return prev;
				const active = (1 - prev.active) as 0 | 1;
				const slots: [number, number] = [...prev.slots];
				slots[active] = index;
				return { slots, active };
			});
		});
		return () => {
			cancelled = true;
		};
	}, [index]);

	return (
		<div className="fixed inset-0 z-0 overflow-hidden bg-foreground">
			{plate.slots.map((slot, i) => (
				<div
					key={`plate-${i === 0 ? "a" : "b"}`}
					className={`absolute inset-0 transition-opacity ease-out ${
						reduced ? "duration-0" : "duration-500"
					} ${plate.active === i ? "opacity-100" : "opacity-0"}`}
				>
					<CityDitherPlate
						image={cityImage(CITIES[slot])}
						alt={CITIES[slot].name}
						focusX={CITIES[slot].focusX}
						focusY={CITIES[slot].focusY}
					/>
				</div>
			))}
			<div className="absolute inset-0 bg-foreground/70" />
		</div>
	);
}

function Fall2026() {
	const [index, setIndex] = useState(0);
	const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
	const headerRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLElement>(null);
	const footerRef = useRef<HTMLDivElement>(null);
	const [listPad, setListPad] = useState<{ top: number; bottom: number }>({
		top: 0,
		bottom: 0,
	});
	const reduced = usePrefersReducedMotion();
	const placed = listPad.top > 0;

	useLayoutEffect(() => {
		const header = headerRef.current;
		if (!header) return;
		const footer = footerRef.current;

		const compute = () => {
			const headerH = header.offsetHeight;
			const footerH = footer?.offsetHeight ?? 0;
			const row = rowRefs.current[0]?.getBoundingClientRect().height ?? 0;
			const line = activeLine(headerH);
			setListPad({
				top: Math.max(headerH + 24, Math.round(line - row / 2)),
				bottom: Math.max(
					64,
					Math.round(window.innerHeight - line - row * 1.5 - footerH),
				),
			});
		};

		compute();
		const observer = new ResizeObserver(compute);
		observer.observe(header);
		if (footer) observer.observe(footer);
		window.addEventListener("resize", compute);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", compute);
		};
	}, []);

	useEffect(() => {
		const onScroll = () => {
			const headerBottom = headerRef.current?.offsetHeight ?? 0;

			const line = activeLine(headerBottom);
			let best = 0;
			let bestDistance = Number.POSITIVE_INFINITY;

			rowRefs.current.forEach((row, i) => {
				if (!row) return;
				const box = row.getBoundingClientRect();
				const distance = Math.abs((box.top + box.bottom) / 2 - line);
				if (distance < bestDistance) {
					bestDistance = distance;
					best = i;
				}
			});

			const doc = document.documentElement;
			if (window.scrollY <= 4) best = 0;
			else if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4)
				best = CITIES.length - 1;
			setIndex(best);

			const list = listRef.current;
			if (!list) return;
			const top = list.getBoundingClientRect().top;
			const gone = headerBottom + 8 - top;
			const solid = headerBottom + 120 - top;
			const mask = `linear-gradient(to bottom, transparent ${gone}px, black ${solid}px)`;
			list.style.maskImage = mask;
			list.style.webkitMaskImage = mask;
		};

		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		return () => {
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
		};
	}, []);

	return (
		<div className="relative">
			<CityBackdrop index={index} />

			<div
				ref={headerRef}
				className="fixed top-0 right-0 left-0 z-(--z-nav) pb-10 md:pb-14"
			>
				<div className="[--background:black] [--foreground:white]">
					<Navbar />
				</div>
				<div className="px-4 pt-4 md:px-10 md:pt-8 flex flex-col md:flex-row md:items-start md:justify-between md:gap-16">
					<h1 className="font-medium text-[clamp(2.25rem,5vw,3.75rem)] leading-[1] tracking-[-.045em] text-background">
						Chelsea Commons
						<br />
						Fall 2026
					</h1>

					<div className="mt-7 shrink-0 md:mt-0">
						<Button
							size="xl"
							className="link-static rounded-full bg-background font-normal text-foreground hover:bg-background/75"
							asChild
						>
							<Link to="/rsvp" target="_blank" rel="noopener noreferrer">
								Sign up for events
							</Link>
						</Button>
					</div>
				</div>
			</div>

			<main
				ref={listRef}
				className="relative z-10 pt-[32rem] md:pt-[28rem]"
				style={listPad.top ? { paddingTop: listPad.top } : undefined}
			>
				<ul
					className="px-4 md:px-10"
					style={listPad.bottom ? { paddingBottom: listPad.bottom } : undefined}
				>
					{CITIES.map((city, i) => (
						<motion.li
							key={city.name}
							ref={(el) => {
								rowRefs.current[i] = el;
							}}
							initial={{ opacity: 0, y: 14 }}
							animate={placed ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
							transition={{
								duration: reduced ? 0 : 0.35,
								delay: reduced ? 0 : i * 0.09,
								ease: "easeOut",
							}}
							className="border-b border-background/30 first:border-t"
						>
							<div className="flex items-baseline gap-4 py-[5svh] md:gap-8 md:py-[6svh]">
								<span
									className={`font-mono text-base tracking-[0.18em] transition-colors duration-500 md:text-2xl ${
										i === index ? "text-background" : "text-background/70"
									}`}
								>
									{String(i + 1).padStart(2, "0")}
								</span>
								<span
									className={`text-4xl leading-none tracking-[-.04em] text-background transition-opacity duration-500 md:text-7xl ${
										i === index ? "opacity-100" : "opacity-75"
									}`}
								>
									{city.name}
								</span>
								<span
									className={`ml-auto font-mono text-xs tracking-[0.18em] transition-colors duration-500 ${
										i === index ? "text-background" : "text-background/70"
									}`}
								>
									{city.state}
								</span>
							</div>
						</motion.li>
					))}
				</ul>

				<div ref={footerRef} className="overflow-hidden pb-[8svh] select-none">
					<FitText className="tracking-[-.045em] text-8xl leading-none text-background opacity-90">
						SEE YOU
					</FitText>
					<FitText className="tracking-[-.045em] text-8xl leading-none text-background opacity-90">
						THERE
					</FitText>
				</div>
			</main>
		</div>
	);
}
