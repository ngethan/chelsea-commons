import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ease, frame, prints } from "./film";

export function Mark() {
	return (
		<svg aria-hidden="true" viewBox="-50 -50 100 100" fill="currentColor">
			{[0, 30, 60, 90, 120, 150].map((deg) => (
				<rect
					key={deg}
					x="-6"
					y="-50"
					width="12"
					height="100"
					transform={`rotate(${deg})`}
				/>
			))}
		</svg>
	);
}

function Cities() {
	const [now, setNow] = useState<Date>();
	useEffect(() => {
		setNow(new Date());
		const id = setInterval(() => setNow(new Date()), 15000);
		return () => clearInterval(id);
	}, []);
	return (
		<div className="cities">
			{["New York", "San Francisco"].map((city, i) => (
				<div key={city}>
					<span>{city}</span>{" "}
					<time>
						{now?.toLocaleTimeString("en-US", {
							timeZone: i ? "America/Los_Angeles" : "America/New_York",
							hour: "numeric",
							minute: "2-digit",
						})}
					</time>
				</div>
			))}
		</div>
	);
}

function Headline() {
	let index = 0;
	return (
		<h1 aria-label="Ambition loves company">
			{["Ambition", "loves", "company"].map((word) => (
				<span key={word} aria-hidden="true">
					{Array.from(word, (letter) => {
						const n = index++;
						return (
							<span
								className="letter"
								key={n}
								style={{ animationDelay: `${n * 32}ms` }}
							>
								{letter}
								<i
									style={{
										backgroundImage: `url(/film/${prints[n % prints.length][0]}.webp)`,
									}}
								/>
							</span>
						);
					})}
				</span>
			))}
		</h1>
	);
}

export function Reel() {
	const reel = useRef<HTMLElement>(null);
	const rotation = useRef(0);
	const [paused, setPaused] = useState(false);
	useEffect(() => {
		const root = reel.current;
		if (!root) return;
		const still = matchMedia("(prefers-reduced-motion: reduce)");
		function part(selector: string) {
			const node = root?.querySelector<HTMLElement>(selector);
			if (!node) throw new Error(`Missing reel element ${selector}`);
			return node;
		}
		const stage = part(".stage");
		const tiles = Array.from(stage.querySelectorAll<HTMLElement>(".frame"));
		const title = part("h1");
		const base = part(".opening");
		const light = part(".light");
		const copy = part(".story");
		const star = part(".core");
		let w = 0;
		let h = 0;
		let target = 0;
		let p = 0;
		let turn = rotation.current;
		let velocity = 0;
		let previous = 0;
		let raf = 0;
		let drag: number | undefined;
		let lastMove = 0;
		let visible = false;
		function tick(time: number) {
			raf = 0;
			if (!visible) return;
			const dt = Math.min(50, time - previous);
			previous = time;
			p += (target - p) * (1 - Math.exp(-dt / 72));
			if (Math.abs(p - target) < 0.0001) p = target;
			if (!paused && p < 0.68 && drag === undefined) {
				turn += dt * (velocity + 0.000025);
				velocity *= Math.exp(-dt / 330);
			}
			const current = (12 - (Math.round((turn * 6) / Math.PI) % 12)) % 12;
			stage.style.setProperty("--ink", `#${prints[current][1]}`);
			const shrink = ease(p, 0, 0.55);
			const white = ease(p, 2.04, 2.64);
			const enter = ease(p, 4.32, 4.98);
			title.style.transform = `scale(${1 - shrink}) rotate(${-12 * shrink}deg)`;
			base.style.opacity = String(1 - ease(p, 0, 0.34));
			base.inert = p > 0.32;
			light.style.transform = `scale(${white})`;
			copy.style.transform = `scale(${0.6 + 0.4 * enter})`;
			copy.style.opacity = String(enter);
			copy.inert = enter === 0;
			const dot =
				ease(p, 0.48, 0.67) -
				ease(p, 0.8, 1.04) +
				ease(p, 3.87, 4.16) -
				ease(p, 4.25, 4.62);
			star.style.transform = `scale(${dot}) rotate(${p * 180}deg)`;
			star.style.color = white ? "black" : "white";
			tiles.forEach((tile, i) => {
				const f = frame(i, p, w, h, turn);
				tile.style.transform = `translate3d(${f.x}px,${f.y}px,0) rotate(${f.angle}deg) scale(${f.size / 300})`;
				tile.style.zIndex = String(Math.round(f.size));
				tile.style.opacity = f.size < 1 ? "0" : "1";
				const image = tile.firstElementChild;
				if (i < 12 && image instanceof HTMLImageElement)
					image.style.opacity = String(1 - dot);
			});
			if (p !== target || (!paused && p < 0.68)) request();
		}
		function request() {
			if (visible && !raf) raf = requestAnimationFrame(tick);
		}
		function scroll() {
			target = Math.max(0, -(root?.getBoundingClientRect().top ?? 0) / h);
			if (target > 0) stage.classList.remove("premiere");
			if (!visible) p = target;
			request();
		}
		function resize() {
			if (w === stage.clientWidth && h === stage.clientHeight) return;
			w = stage.clientWidth;
			h = stage.clientHeight;
			scroll();
			p = target;
		}
		function down(e: PointerEvent) {
			stage.classList.remove("premiere");
			if (
				still.matches ||
				(e.target as HTMLElement).closest("a,button") ||
				p > 0.1
			)
				return;
			drag = e.clientX;
			lastMove = e.timeStamp;
			velocity = 0;
			stage.setPointerCapture(e.pointerId);
		}
		function move(e: PointerEvent) {
			if (drag === undefined) return;
			const delta = ((e.clientX - drag) * 3) / w;
			turn += delta;
			velocity = Math.min(
				0.004,
				Math.max(-0.004, delta / Math.max(12, e.timeStamp - lastMove)),
			);
			drag = e.clientX;
			lastMove = e.timeStamp;
			request();
		}
		function up(e: PointerEvent) {
			if (e.timeStamp - lastMove > 90) velocity = 0;
			drag = undefined;
		}
		function setup() {
			visible = !still.matches;
			if (!visible) {
				stage.classList.remove("premiere");
				base.inert = copy.inert = false;
				for (const el of [title, base, copy]) el.removeAttribute("style");
				for (const tile of tiles) {
					tile.style.opacity = "";
					tile.querySelector("img")?.style.removeProperty("opacity");
				}
			}
			resize();
			request();
		}
		setup();
		if (paused) stage.classList.remove("premiere");
		try {
			if (
				!paused &&
				!still.matches &&
				!target &&
				!sessionStorage.getItem("cc-intro")
			) {
				stage.classList.add("premiere");
				sessionStorage.setItem("cc-intro", "1");
			}
		} catch {
			/* Keep the still headline when storage is unavailable. */
		}
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting && !still.matches;
			request();
		});
		observer.observe(stage);
		const events = new AbortController();
		const options = { signal: events.signal };
		window.addEventListener("scroll", scroll, options);
		window.addEventListener("resize", resize, options);
		still.addEventListener("change", setup, options);
		stage.addEventListener("pointerdown", down, options);
		stage.addEventListener("pointermove", move, options);
		stage.addEventListener("lostpointercapture", up, options);
		return () => {
			rotation.current = turn;
			events.abort();
			observer.disconnect();
			cancelAnimationFrame(raf);
		};
	}, [paused]);
	return (
		<section className="reel" ref={reel}>
			<div id="community" />
			<div className="stage">
				<div className="light" />
				<div className="opening">
					<nav>
						<Link to="/" className="identity">
							<Mark />
							Chelsea Commons
						</Link>
						<Link to="/about">About</Link>
						<Link to="/events">Events</Link>
						<Link
							className="reply"
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
						>
							RSVP <ArrowUpRight size={17} />
						</Link>
					</nav>
					<Cities />
					<a
						className="down"
						href="#community"
						aria-label="About the community"
					>
						<ArrowDown size={28} strokeWidth={1.4} />
					</a>
					<button
						className="pause"
						type="button"
						onClick={() => setPaused(!paused)}
					>
						{paused ? "Resume" : "Pause"} animation
					</button>
				</div>
				<Headline />
				<div className="prints" aria-hidden="true">
					{prints.map(([id, color]) => (
						<div
							className="frame"
							key={id}
							style={{ backgroundColor: `#${color}` }}
						>
							<img src={`/film/${id}.webp`} alt="" draggable={false} />
						</div>
					))}
					<div className="frame">
						<Mark />
					</div>
				</div>
				<div className="core">
					<Mark />
				</div>
				<div className="story">
					<p>
						A community of young, ambitious builders, operators, and founders in
						New York and San Francisco, born out of a house in Chelsea. Our San
						Francisco house is opening. We host dinners, mixers, and events
						across both cities.
					</p>
					<p>
						Want to come to an event? Fill out our{" "}
						<Link to="/rsvp" target="_blank" rel="noopener noreferrer">
							interest form
						</Link>
						!
					</p>
				</div>
			</div>
		</section>
	);
}
