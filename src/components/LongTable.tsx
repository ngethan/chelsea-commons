import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUpRight, Pause, Play } from "lucide-react";
import {
	motion,
	useInView,
	useMotionValueEvent,
	useReducedMotion,
	useScroll,
	useTransform,
} from "motion/react";
import { type CSSProperties, useRef, useState } from "react";
import "./long-table.css";

// Normalized coordinates of the far end of each table.
const summer = {
	dinners: [
		{
			name: "menlo",
			label: "Menlo Ventures and Rho",
			x: 53,
			y: 41,
			aspect: 4 / 3,
		},
		{ name: "sidewalk", label: "Soxton AI", x: 49, y: 33, aspect: 4 / 3 },
		{ name: "m13", label: "M13", x: 55, y: 52, aspect: 1152 / 1162 },
		{ name: "stripe", label: "Stripe", x: 56, y: 25, aspect: 1.5 },
		{ name: "tq", label: "TQ Ventures", x: 56, y: 59, aspect: 1526 / 1569 },
	],
	photos: [
		"friends",
		"pasta",
		"lift",
		"build",
		"sushi",
		"poker",
		"boat",
		"liberty",
		"conversation",
		"skyline",
		"harvey",
		"team",
		"roof",
		"dinner",
	],
};
const { dinners, photos } = summer;
const image = (name: string) => `/assets/summer/${name}.webp`;

function dinnerSources(name: string) {
	return {
		src: image(name),
		srcSet:
			name === "m13"
				? undefined
				: `${image(`${name}-small`)} 1200w, ${image(name)} ${name === "tq" ? 1526 : 2000}w`,
		sizes: "(max-width: 700px) 400px, 100vw",
	};
}

export function LongTable() {
	const stage = useRef<HTMLElement>(null);
	const reduced = useReducedMotion();
	const visible = useInView(stage);
	const [paused, setPaused] = useState(false);
	const [index, setIndex] = useState(0);
	const [pulledBack, setPulledBack] = useState(false);
	const { scrollYProgress } = useScroll({
		target: stage,
		offset: ["start start", "end end"],
	});
	const opacity = useTransform(scrollYProgress, [0, 0.22], [1, 0]);
	const scale = useTransform(scrollYProgress, [0, 0.85, 1], [1, 0.27, 0.25]);
	useMotionValueEvent(scrollYProgress, "change", (v) =>
		setPulledBack(v >= 0.22),
	);
	// The contact sheet has fourteen places around the center frame.
	const first = photos.length > 14 ? index : 0;
	const prints = Array.from(
		{ length: 14 },
		(_, i) => photos[(first + i) % photos.length],
	);
	const next = (index + 1) % dinners.length;
	const touch = useRef(0);
	const advance = (step: number) =>
		setIndex((i) => (i + step + dinners.length) % dinners.length);
	return (
		<section ref={stage} className="long-table" aria-label="Summer dinners">
			<div className="table-screen">
				<motion.div className="summer-wall" style={{ scale }}>
					<div
						className="dinner"
						style={{
							animationPlayState:
								paused || !visible || pulledBack ? "paused" : "running",
						}}
						onPointerMove={(e) => {
							if (
								!reduced &&
								e.pointerType === "mouse" &&
								!paused &&
								!pulledBack
							)
								e.currentTarget.style.setProperty(
									"--pan",
									`${(e.clientX / window.innerWidth - 0.5) * 2}vw`,
								);
						}}
						onPointerLeave={(e) =>
							e.currentTarget.style.removeProperty("--pan")
						}
						onTouchStart={(e) => {
							touch.current = e.touches[0].clientX;
						}}
						onTouchEnd={(e) => {
							const dx = e.changedTouches[0].clientX - touch.current;
							if (Math.abs(dx) > 55 && !pulledBack) advance(dx < 0 ? 1 : -1);
						}}
					>
						{dinners.map(({ name, label, x, y, aspect }, i) => (
							<picture
								key={name}
								hidden={index !== i && next !== i}
								className={next === i ? "arrival" : "current"}
								aria-hidden={index !== i}
							>
								<img
									{...dinnerSources(name)}
									alt={`Chelsea Commons dinner with ${label}`}
									fetchPriority={i === 0 ? "high" : "low"}
									draggable={false}
									style={
										{
											"--x": `${x}%`,
											"--y": `${y}%`,
											"--width": `${Math.max(52 / x, 52 / (100 - x)) * 100}vw`,
											"--height": `${(48 / (100 - y)) * aspect * 100}svh`,
										} as CSSProperties
									}
									onAnimationEnd={i === index ? () => advance(1) : undefined}
								/>
							</picture>
						))}
					</div>
					<div className="summer-prints" aria-hidden="true">
						{prints.map((name) => (
							<img key={name} alt="" src={image(name)} fetchPriority="low" />
						))}
					</div>
				</motion.div>
				<motion.div
					className="table-overlay"
					style={{ opacity }}
					inert={pulledBack && !reduced}
				>
					<nav className="flex items-center gap-4 sm:gap-8 font-medium text-sm sm:text-base">
						<Link
							to="/"
							className="mr-auto flex gap-2 items-center text-[min(4.7vw,18px)] sm:text-2xl tracking-[-0.035em]"
						>
							<svg
								aria-hidden="true"
								viewBox="-16 -16 32 32"
								className="size-6 sm:size-8"
								stroke="currentColor"
								strokeWidth="3.5"
							>
								{[0, 30, 60, 90, 120, 150].map((angle) => (
									<path
										key={angle}
										transform={`rotate(${angle})`}
										d="M0 -16V16"
									/>
								))}
							</svg>
							Chelsea Commons
						</Link>
						<Link to="/about">About</Link>
						<Link to="/events">Events</Link>
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="table-rsvp"
						>
							RSVP <ArrowUpRight size={18} />
						</Link>
					</nav>
					<h1>
						Ambition loves <span>company</span>
					</h1>
					<div className="table-controls">
						<div className="flex items-center gap-4">
							<button
								type="button"
								aria-label={paused ? "Play dinners" : "Pause dinners"}
								className="size-11 grid place-items-center rounded-full border border-white/60 hover:bg-white/20 motion-reduce:hidden"
								onClick={() => setPaused(!paused)}
							>
								{paused ? (
									<Play size={16} fill="currentColor" />
								) : (
									<Pause size={16} fill="currentColor" />
								)}
							</button>
							<span className="hidden sm:block text-sm tabular-nums">
								{String(index + 1).padStart(2, "0")}{" "}
								<span className="mx-1 opacity-60">/</span>{" "}
								{String(dinners.length).padStart(2, "0")}
							</span>
						</div>
						<div className="flex gap-1 sm:gap-2 min-w-0">
							{dinners.map(({ name, label }, i) => (
								<button
									type="button"
									key={name}
									aria-label={`Show ${label} dinner`}
									aria-pressed={index === i}
									onClick={() => setIndex(i)}
								>
									<img {...dinnerSources(name)} alt="" />
								</button>
							))}
						</div>
						<a
							href="#community"
							aria-label="Scroll to community"
							className="flex items-center justify-end gap-3 h-11 min-w-10 text-sm"
						>
							<span className="hidden sm:block">Scroll</span>
							<ArrowDown size={21} />
						</a>
					</div>
				</motion.div>
			</div>
		</section>
	);
}
