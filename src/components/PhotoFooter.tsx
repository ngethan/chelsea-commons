import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { useIsMobile } from "../hooks/use-mobile";

// Orbit photo, width, height, center x/y in the still composition, tilt (degrees).
type Print = [number, number, number, number, number, number];
const desktop: Print[] = [
	[1, 111, 148, 43, 367, -13],
	[33, 180, 129, 167, 370, 11],
	[7, 134, 172, 315, 355, -15],
	[13, 165, 126, 445, 373, 14],
	[19, 126, 166, 585, 354, -7],
	[26, 173, 153, 753, 361, 14],
	[2, 149, 167, 937, 357, -11],
	[15, 112, 112, 173, 106, -8],
	[14, 134, 89, 721, 144, 6],
	[10, 169, 116, 70, 381, 8],
	[5, 117, 121, 205, 382, -8],
	[28, 149, 108, 364, 386, 6],
	[16, 130, 130, 521, 374, -11],
	[11, 161, 127, 665, 375, 9],
	[27, 145, 121, 812, 380, -9],
	[34, 147, 118, 935, 382, 7],
];
const mobile: Print[] = [
	[1, 122, 162, 51, 549, -12],
	[33, 163, 131, 165, 566, 13],
	[7, 141, 184, 298, 539, -14],
	[19, 130, 156, 443, 550, 9],
	[15, 132, 132, 155, 125, -7],
	[14, 128, 91, 340, 166, 8],
	[10, 158, 124, 62, 563, 8],
	[16, 134, 134, 190, 559, -10],
	[11, 156, 123, 321, 566, 9],
	[5, 126, 131, 459, 557, -7],
];

export function PhotoFooter() {
	const scene = useRef<HTMLDivElement>(null);
	const phone = useIsMobile();
	const prints = phone ? mobile : desktop;
	const width = phone ? 500 : 1000;
	const height = phone ? 620 : 430;
	useEffect(() => {
		const root = scene.current;
		if (!root) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let dispose: (() => void) | undefined;
		let active = true;
		const preload = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting || reduced.matches) return;
				preload.disconnect();
				import("matter-js")
					.then(({ default: Matter }) => {
						if (active && !reduced.matches)
							dispose = play(Matter, root, prints, width, height, reduced);
					})
					.catch(() => {}); // The still prints also serve as the no-script fallback.
			},
			{ rootMargin: "500px" },
		);
		preload.observe(root);
		return () => {
			active = false;
			preload.disconnect();
			dispose?.();
		};
	}, [prints, width, height]);
	return (
		<footer
			style={{ filter: "none" }}
			className="border-t border-neutral-200 bg-white"
		>
			<div className="flex items-start justify-between px-4 py-6 md:px-10 md:py-9 text-sm md:text-lg tracking-tight leading-tight">
				<div>
					<a
						className="hover:underline underline-offset-4"
						href="mailto:hey@chelseacommons.co"
					>
						hey@chelseacommons.co
					</a>
					<p className="text-neutral-600">New York and San Francisco</p>
				</div>
				<nav
					aria-label="Footer"
					className="flex flex-col items-end gap-1 md:flex-row md:gap-8 [&_a:hover]:underline underline-offset-4"
				>
					<a
						className="inline-flex items-center gap-0.5"
						href="https://www.linkedin.com/company/the-chelsea-commons/"
						target="_blank"
						rel="noopener noreferrer"
					>
						LinkedIn
						<ArrowUpRight className="size-[1em]" />
					</a>
					<Link to="/privacy">Privacy</Link>
					<Link to="/terms">Terms</Link>
				</nav>
			</div>
			<div
				ref={scene}
				className="relative isolate overflow-hidden select-none aspect-[500/620] md:aspect-[1000/430]"
			>
				<div className="absolute w-full text-center top-[44%] md:top-[47%] -translate-y-1/2 font-normal text-[22.5vw] md:text-[12.55vw] leading-[.85] tracking-[-.052em]">
					Chelsea Commons
				</div>
				{prints.map(([id, w, h, x, y, angle]) => (
					<img
						key={id}
						src={`/orbit/${id}.webp`}
						alt=""
						draggable={false}
						loading="lazy"
						className="absolute object-cover shadow-[0_3px_10px_#0002,0_1px_2px_#0002] motion-safe:touch-pan-y motion-safe:cursor-grab motion-safe:active:cursor-grabbing"
						style={{
							width: `${(100 * w) / width}%`,
							height: `${(100 * h) / height}%`,
							left: `${(100 * (x - w / 2)) / width}%`,
							top: `${(100 * (y - h / 2)) / height}%`,
							transform: `rotate(${angle}deg)`,
						}}
					/>
				))}
			</div>
		</footer>
	);
}

function play(
	Matter: typeof import("matter-js"),
	root: HTMLElement,
	prints: Print[],
	width: number,
	height: number,
	reduced: MediaQueryList,
) {
	const { Engine, Body, Bodies, Composite, Sleeping } = Matter;
	const engine = Engine.create({ enableSleeping: true, positionIterations: 9 });
	engine.gravity.scale = 0.00135;
	const images = Array.from(root.querySelectorAll("img"));
	const wall = (
		x: number,
		y: number,
		w: number,
		h: number,
		angle = 0,
		category = 1,
	) =>
		Bodies.rectangle(x, y, w, h, {
			isStatic: true,
			angle,
			collisionFilter: { category },
		});
	const phone = width === 500;
	Composite.add(engine.world, [
		wall(-72, height / 2, 100, height * 4),
		wall(width + 72, height / 2, 100, height * 4),
		wall(width / 2, height + 58, width + 400, 100),
		// Short ledges on the ascenders and the lower-case letters.
		...(phone
			? [wall(149, 200, 106, 20, -0.07, 2), wall(341, 215, 113, 20, 0.04, 2)]
			: [wall(152, 171, 87, 20, -0.06, 2), wall(724, 196, 130, 20, 0.04, 2)]),
	]);
	const cards = prints.map(([, w, h, x, y, angle], i) => {
		const perched = y < height / 2;
		// Two depths let the edges overlap while neighboring prints knock together.
		const layer = perched ? 16 : i < (phone ? 4 : 7) ? 4 : 8;
		const body = Bodies.rectangle(
			x,
			-h - i * (phone ? 77 : 49),
			w * (phone ? 0.83 : 0.85),
			h * 0.96,
			{
				angle: angle * 0.044,
				friction: 0.24,
				restitution: 0.13,
				frictionAir: 0.028,
				sleepThreshold: 24,
				collisionFilter: {
					category: layer,
					mask: 1 | layer | (perched ? 2 : 0),
				},
			},
		);
		Body.setInertia(body, body.inertia * 2);
		Body.setAngularVelocity(body, -angle * 0.00155);
		return body;
	});
	Composite.add(engine.world, cards);
	let frame = 0;
	let last = 0;
	let elapsed = 0;
	// Run the same fixed steps faster on entry so the prints land in the same places.
	let playbackRate = 4.25;
	let visible = false;
	let z = 1;
	let quietTime = 0;
	let held:
		| {
				body: (typeof cards)[number];
				id: number;
				x: number;
				y: number;
				dx: number;
				dy: number;
		  }
		| undefined;
	function paint() {
		cards.forEach(({ position, angle }, i) => {
			const [, w, h, x, y] = prints[i];
			images[i].style.transform =
				`translate(${(100 * (position.x - x)) / w}%,${(100 * (position.y - y)) / h}%) rotate(${angle + (prints[i][5] * Math.PI) / 180}rad)`;
		});
	}
	function wake() {
		if (!frame && visible && !reduced.matches)
			frame = requestAnimationFrame(tick);
	}
	function tick(now: number) {
		frame = 0;
		elapsed += last ? Math.min(now - last, 50) * playbackRate : 0;
		last = now;
		const step = 1000 / 120;
		while (elapsed >= step) {
			if (held) {
				quietTime = 0;
				const { body, x, y, dx, dy } = held;
				Sleeping.set(body, false);
				const vx = x - body.position.x - dx;
				const vy = Math.max(45, y - dy) - body.position.y;
				const gain = Math.min(0.38, 26 / (Math.hypot(vx, vy) || 1));
				Body.setVelocity(body, { x: vx * gain, y: vy * gain });
				Body.setAngularVelocity(
					body,
					Math.max(
						-0.09,
						Math.min(0.09, (dx * vy - dy * vx) * 0.000008 - body.angle * 0.08),
					),
				);
			}
			Engine.update(engine, step);
			elapsed -= step;
			quietTime += step;
		}
		paint();
		// End even a precariously balanced stack before tiny corrections become visible.
		if (held || (quietTime < 4500 && cards.some((b) => !b.isSleeping))) wake();
		else last = 0;
	}
	const observer = new IntersectionObserver(
		([entry]) => {
			visible = entry.isIntersecting;
			if (visible) wake();
			else {
				cancelAnimationFrame(frame);
				frame = last = 0;
			}
		},
		{ rootMargin: "0px 0px -120px" },
	);
	paint();
	observer.observe(root);
	const controller = new AbortController();
	const options = { signal: controller.signal };
	const point = (e: PointerEvent) => {
		const rect = root.getBoundingClientRect();
		return {
			x: ((e.clientX - rect.left) * width) / rect.width,
			y: ((e.clientY - rect.top) * height) / rect.height,
		};
	};
	images.forEach((img, i) => {
		let press: PointerEvent | undefined;
		img.addEventListener(
			"pointerdown",
			(e) => {
				if (held || e.button !== 0 || reduced.matches) return;
				press = e;
				img.setPointerCapture(e.pointerId);
			},
			options,
		);
		img.addEventListener(
			"pointermove",
			(e) => {
				if (held || press?.pointerId !== e.pointerId) return;
				// Leave vertical touch gestures entirely to the page.
				if (
					e.pointerType === "touch" &&
					Math.abs(e.clientX - press.clientX) < 8
				)
					return;
				const body = cards[i];
				const { x, y } = point(press);
				press = undefined;
				playbackRate = 1;
				img.style.zIndex = String(++z);
				body.collisionFilter.mask = 1;
				quietTime = 0;
				held = {
					body,
					id: e.pointerId,
					x,
					y,
					dx: x - body.position.x,
					dy: y - body.position.y,
				};
				wake();
			},
			options,
		);
		img.addEventListener(
			"lostpointercapture",
			() => {
				press = undefined;
			},
			options,
		);
	});
	root.addEventListener(
		"pointermove",
		(e) => {
			if (held?.id === e.pointerId) Object.assign(held, point(e));
		},
		options,
	);
	root.addEventListener(
		"lostpointercapture",
		(e) => {
			if (held?.id !== e.pointerId) return;
			const { body } = held;
			if (body.collisionFilter.category === 16)
				body.collisionFilter.category = 8;
			body.collisionFilter.mask =
				1 |
				(body.collisionFilter.category ?? 0) |
				(body.position.y < height * 0.22 ? 2 : 0);
			held = undefined;
		},
		options,
	);
	function stop() {
		cancelAnimationFrame(frame);
		observer.disconnect();
		controller.abort();
		images.forEach((img, i) => {
			img.style.transform = `rotate(${prints[i][5]}deg)`;
			img.style.zIndex = "";
		});
	}
	reduced.addEventListener("change", stop, options);
	return stop;
}
