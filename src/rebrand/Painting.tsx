import { useEffect, useRef } from "react";
import { cn } from "../lib/utils";
import { glPaint } from "./gl-paint";

// Each painting, and its shape on a wide screen and on a phone.
type View = {
	alt: string;
	wide: [number, number];
	tall: [number, number];
	/** How much of a wide one has to be on screen before it paints itself. */
	starts?: number;
	/** How it paints itself, if not like PACE. */
	pace?: Pace;
};
type Pace = {
	/** How much of it is up when it begins, from 0 to 1. Below 0.1 it looks blank. */
	start: number;
	/** The blue painting in: seconds from 0 to 1. */
	paint: number;
	/** How much of it is up when the color starts. */
	dawn: number;
	/** The color sweeping over the blue: seconds from first to last. */
	sunrise: number;
	/** Drawings a second, like hand-drawn film. */
	drawings: number;
};
const PACE: Pace = {
	start: 0,
	paint: 1.3,
	dawn: 0.6,
	sunrise: 1.3,
	drawings: 12,
};
// For a painting on the first screen, where the wait is felt. It takes 1.5
// seconds: (dawn - start) * paint + sunrise.
const QUICK: Pace = {
	start: 0.1,
	paint: 0.9,
	dawn: 0.6,
	sunrise: 1.05,
	drawings: 30,
};
const PAINTINGS = {
	// Midtown, with a low city and open sky on its left for text to sit in.
	rise: {
		alt: "A painting of old Manhattan rooftops climbing to the Midtown towers in low sun",
		wide: [2752, 1216],
		tall: [1200, 1242],
		// On wide screens text shares its sky, and is all on screen first.
		starts: 0.3,
	},
	street: {
		alt: "A painting of a sunlit row of New York walk-ups, with towers in the haze",
		wide: [2752, 1035],
		tall: [1200, 917],
		pace: QUICK,
	},
	rooftop: {
		alt: "A painting of a long table set for dinner on a rooftop in late sun, with string lights and flowers",
		wide: [2752, 1294],
		tall: [1200, 813],
		pace: QUICK,
	},
} satisfies Record<string, View>;
const WIDTHS = [1600, 2752, 3840];

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D art;
uniform sampler2D strokes;
uniform float painted;
uniform float lit;
void main() {
	vec3 paint = texture2D(art, uv).rgb;
	vec2 when = texture2D(strokes, uv).rg;
	float wet = smoothstep(-0.01, 0.01, painted * 1.04 - 0.01 - when.r);
	float sun = smoothstep(-0.03, 0.03, lit * 1.06 - 0.03 - when.g);
	// Before the light comes it is one blue, thick to thin. White is bare paper.
	float tone = dot(paint, vec3(0.3, 0.59, 0.11));
	vec3 early = mix(vec3(0.02, 0.1, 0.42), vec3(0.2, 0.4, 0.85), smoothstep(0.08, 0.5, tone));
	early = mix(early, vec3(0.82, 0.9, 1.0), smoothstep(0.42, 0.92, tone));
	early = mix(early, vec3(1.0), smoothstep(0.92, 1.0, min(paint.r, min(paint.g, paint.b))));
	gl_FragColor = vec4(mix(vec3(1.0), mix(early, paint, sun), wet), 1.0);
}`;

// How much of a painting has to be on screen before it paints itself.
const SEEN = 0.15;

/**
 * A view of the city on bare white paper, for a page's text to follow. It
 * paints itself once, the first time it is reached, and turns from blue to full
 * color as it scrolls into view. After that it is a plain image.
 */
export function Painting({
	name,
	sizes = "100vw",
	className,
}: { name: keyof typeof PAINTINGS; sizes?: string; className?: string }) {
	const { alt, wide, tall, starts = SEEN, pace = PACE }: View = PAINTINGS[name];
	const box = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const root = box.current;
		const image = root?.querySelector("img");
		if (!root || !image) return;
		const finish = () => {
			root.dataset.painted = "";
		};
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
		// On a slow connection rebrand.css has already shown it, so leave it up.
		if (getComputedStyle(image).opacity === "1") return finish();
		root.dataset.painted = "no";
		const canvas = document.createElement("canvas");
		let frame = 0;
		let gone = false;
		let stop = () => {};

		async function start() {
			if (!root || !image) return;
			const strokes = new Image();
			const phone = image.currentSrc.includes("-tall");
			const { start, paint: up, dawn, sunrise, drawings } = pace;
			strokes.src = `/painted/strokes-${phone ? "tall" : "wide"}.webp`;
			await Promise.all([image.decode(), strokes.decode()]);
			if (gone) return;
			canvas.width = Math.min(
				image.naturalWidth,
				Math.round(root.clientWidth * Math.min(devicePixelRatio, 1.5)),
			);
			canvas.height = Math.round(
				(canvas.width * root.clientHeight) / root.clientWidth,
			);
			const source = image.currentSrc;
			const paint = glPaint(canvas, FRAGMENT, { art: image, strokes });
			if (!paint) return finish();
			const { gl } = paint;
			const at = { painted: paint.at("painted"), lit: paint.at("lit") };
			let last = 0;
			let painted = start;
			let lit = 0;
			let drawing = -1;
			let drawn = 0;
			let clock = 0;
			function show() {
				gl.uniform1f(at.painted, painted);
				gl.uniform1f(at.lit, lit);
				gl.drawArrays(gl.TRIANGLES, 0, 3);
			}
			if (start) show();
			root.append(canvas);
			function draw(now: number) {
				if (!root) return;
				// A frame after the last drawing, or it shows late. A sum that rounds
				// to 2 is never drawn again, so this doesn't wait for lit === 1.
				if (drawn === 2) return stop();
				frame = requestAnimationFrame(draw);
				const seen = root.getBoundingClientRect();
				const shown = (innerHeight - seen.top) / seen.height;
				if (!last && (shown < (phone ? SEEN : starts) || seen.bottom < 0))
					return;
				const passed = last ? Math.min((now - last) / 1000, 0.05) : 0;
				last = now;
				clock += passed;
				const first = seen.top + scrollY < innerHeight;
				// It hurries after a quick scroll, so the text never meets a blue city.
				const dt = passed * (first ? 1 : Math.max(1, 3 * shown - 2));
				painted = Math.min(1, painted + dt / up + 1e-6);
				// The light follows the scroll, no faster than the sun and never back.
				// On a page's first screen there is no scroll to follow, so it's all lit.
				const goal = first ? 1 : Math.max(0, Math.min(1, (shown - 0.4) / 0.45));
				if (painted > dawn)
					lit = Math.max(lit, Math.min(goal, lit + dt / sunrise));
				if (Math.floor(clock * drawings) === drawing) return;
				drawing = Math.floor(clock * drawings);
				if (painted + lit === drawn) return;
				drawn = painted + lit;
				show();
			}
			// Turning a phone brings in the other view, so stop painting this one.
			function turned() {
				if (image?.currentSrc !== source) stop();
			}
			stop = () => {
				stop = () => {};
				cancelAnimationFrame(frame);
				image.removeEventListener("load", turned);
				finish();
				canvas.remove();
				gl.getExtension("WEBGL_lose_context")?.loseContext();
			};
			image.addEventListener("load", turned);
			canvas.addEventListener("webglcontextlost", () => stop());
			frame = requestAnimationFrame(draw);
		}
		const near = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				near.disconnect();
				start().catch(finish);
			},
			{ rootMargin: "100% 0px" },
		);
		near.observe(root);
		return () => {
			gone = true;
			near.disconnect();
			stop();
		};
	}, [starts, pace]);

	return (
		<div ref={box} className={cn("painting", className)}>
			<picture>
				<source
					media="(width < 700px)"
					srcSet={`/painted/${name}-tall.webp`}
					width={tall[0]}
					height={tall[1]}
				/>
				<img
					src={`/painted/${name}-1600.webp`}
					srcSet={WIDTHS.map((w) => `/painted/${name}-${w}.webp ${w}w`).join(
						", ",
					)}
					sizes={sizes}
					alt={alt}
					width={wide[0]}
					height={wide[1]}
					decoding="async"
				/>
			</picture>
		</div>
	);
}
