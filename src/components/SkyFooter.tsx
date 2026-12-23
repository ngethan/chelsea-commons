import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { cities, sunAt } from "./sky";
import "./SkyFooter.css";

// Sun elevation in degrees, then colors from the zenith to the waterline.
const light = [
	[-15, "#050921", "#10193b", "#243569", "#514d79", "#cc9286"],
	[-7, "#101442", "#373a82", "#9569aa", "#f48685", "#ffc266"],
	[-1, "#47488f", "#bd7fac", "#ff9073", "#ffaf53", "#ffe192"],
	[7, "#448ada", "#84bbeb", "#ffca97", "#ffcd6c", "#fff1c2"],
	[26, "#2473dc", "#56a5ed", "#a9daff", "#daf2ff", "#fff7ea"],
] as const;

const still = new Date("2026-06-22T01:00:00Z");
const clamp = (value: number) => Math.max(0, Math.min(value, 1));

function sky(elevation: number) {
	let i = 1;
	while (i < light.length - 1 && elevation > light[i][0]) i++;
	const low = light[i - 1];
	const high = light[i];
	const mix = clamp((elevation - low[0]) / (high[0] - low[0]));
	const colors = low
		.slice(1)
		.map(
			(color, j) =>
				`color-mix(in oklab, ${color}, ${high[j + 1]} ${mix * 100}%)`,
		);
	return {
		background: `linear-gradient(${colors[0]} 23%, ${colors[1]} 51%, ${colors[2]} 76%, ${colors[3]} 91%, ${colors[4]}) top / 100% var(--height) no-repeat ${colors[3]}`,
	};
}

function Panorama({ date }: { date: Date }) {
	const positions = cities.map((city) => sunAt(date, city));
	const [sf, ny] = positions;
	const height = Math.max(sf.elevation, ny.elevation);
	const night = height < -6;
	// One disk crosses the panorama. The crescent is a stylized night indicator.
	const x = 50 - (sf.west + ny.west) * (night ? -10 : 10);
	const y = night
		? 38 + Math.min(20, -height * 0.4)
		: 5 + 57 * Math.sin((Math.max(0, height) * Math.PI) / 180);
	return (
		<div
			className="panorama absolute inset-0 pointer-events-none"
			aria-hidden="true"
		>
			{positions.map(({ elevation }, i) => (
				<div
					key={cities[i].name}
					className="sky-side absolute inset-x-0 top-0"
					style={sky(elevation)}
				>
					<div
						className="absolute inset-x-0 top-0 h-(--height) bg-[url(/sky/stars.webp)]"
						style={{ opacity: clamp((-elevation - 3) / 9) }}
					/>
					<div
						className="mist"
						style={{ opacity: 0.08 + clamp((elevation + 11) / 20) * 0.72 }}
					/>
				</div>
			))}
			<div
				className={night ? "orb moon" : "orb sun"}
				style={{
					left: `${x}%`,
					bottom: `${y}%`,
					opacity: night ? clamp((-height - 6) / 6) : clamp((height + 5) / 5),
				}}
			/>
			<div className="coast">
				{positions.map(({ elevation }, i) => (
					<div
						key={cities[i].name}
						className="absolute inset-0 bg-[url(/sky/lights.webp)] bg-size-[100%_100%]"
						style={{
							clipPath: i ? "inset(0 0 0 50%)" : "inset(0 50% 0 0)",
							opacity: clamp((4 - elevation) / 10),
						}}
					/>
				))}
			</div>

			<div className="absolute inset-0 bg-[url(/sky/noise.webp)] opacity-[.085]" />
		</div>
	);
}

export function SkyFooter() {
	const footer = useRef<HTMLElement>(null);
	const [date, setDate] = useState<Date>();
	const [paused, setPaused] = useState(false);
	useEffect(() => {
		let timer: number;
		function tick() {
			setDate(new Date());
			timer = window.setTimeout(tick, 60000 - (Date.now() % 60000));
		}
		const observer = new IntersectionObserver(([entry]) => {
			window.clearTimeout(timer);
			if (entry.isIntersecting) tick();
			footer.current?.classList.toggle("in-view", entry.isIntersecting);
		});
		if (footer.current) observer.observe(footer.current);
		return () => {
			observer.disconnect();
			window.clearTimeout(timer);
		};
	}, []);
	return (
		<footer
			ref={footer}
			className="sky-footer relative isolate overflow-hidden bg-white"
			style={{ filter: "none" }}
			data-paused={paused}
		>
			<div className="relative z-10 text-center text-[12.1vw] tracking-[-.047em] font-medium leading-none whitespace-nowrap">
				Chelsea Commons
			</div>
			<div className="relative">
				<div className="firmament relative">
					<Panorama date={date ?? still} />
					<div className="relative flex justify-between px-[4vw] pt-6 text-sm md:text-lg tracking-tight">
						{cities.map(({ name, zone }) => (
							<div
								key={name}
								className="flex max-sm:flex-col sm:items-center gap-x-3 last:items-end sm:last:items-center"
							>
								<span className="font-medium">{name}</span>
								{date && (
									<time dateTime={date.toISOString()} className="tabular-nums">
										{date.toLocaleTimeString("en-US", {
											timeZone: zone,
											hour: "numeric",
											minute: "2-digit",
										})}
									</time>
								)}
							</div>
						))}
					</div>
					<button
						type="button"
						className="absolute top-3 left-1/2 -translate-x-1/2 opacity-0 pointer-events-none focus-visible:opacity-100 bg-white p-2 text-xs sm:text-sm motion-reduce:hidden"
						onClick={() => setPaused(!paused)}
					>
						{paused ? "Resume clouds" : "Pause clouds"}
					</button>
				</div>
				<div className="sky-links relative flex items-center justify-between flex-wrap gap-3 px-[4vw] text-white text-sm md:text-base">
					<a href="mailto:hey@chelseacommons.co">hey@chelseacommons.co</a>
					<div className="flex gap-3 sm:gap-6">
						<a
							href="https://www.linkedin.com/company/the-chelsea-commons/"
							target="_blank"
							rel="noopener noreferrer"
						>
							LinkedIn
						</a>
						<Link to="/privacy">Privacy</Link>
						<Link to="/terms">Terms</Link>
					</div>
				</div>
			</div>
		</footer>
	);
}
