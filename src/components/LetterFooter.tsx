import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

// WebP id, then the part to keep in view: center x, center y, zoom. The first
// fourteen land in the letters, in order. Add more at the end.
const photos = [
	[1, 0.5, 0.45, 1.1],
	[14, 0.45, 0.4, 1.1],
	[15, 0.7, 0.5, 1.4],
	[34, 0.497, 0, 1.15],
	[28, 0.45, 0.6, 1],
	[7, 0.7, 0.4, 1.1],
	[13, 0.4, 0.6, 1.2],
	[16, 0.5, 0.66, 1.6],
	[9, 0.5, 0.4, 1.2],
	[32, 0.53, 0, 1.3],
	[33, 0.5, 0.55, 1.4],
	[2, 0.5, 0.7, 1.3],
	[26, 0.5, 0.6, 1.2],
	[10, 0.5, 0.5, 1.2],
	[5, 0.5, 0.72, 1.5],
	[11, 0.5, 0.5, 1.1],
	[19, 0.6, 0.6, 1.2],
	[27, 0.5, 0.68, 1.5],
	[29, 0.5, 0.5, 1.1],
] as const;
// Letters that rest in black, so the name stays easy to read.
const inked = new Set([1, 2, 5, 7, 10, 11, 13]);
const COUNT = 14;
// Photos that ripple through the letters: all but the ones resting there.
const guests = photos
	.map((_, i) => i)
	.filter((i) => i >= COUNT || inked.has(i));

// Seconds. A burst per word with a breath between, a hold, then the ink.
const landing = Array.from(
	{ length: COUNT },
	(_, i) => i * 0.09 + (i > 6 ? 0.38 : 0),
);
const CUT = 0.15;
const SNAP_AT = 0.32;
const SNAP = 0.4;
const FILLED = landing[COUNT - 1] + SNAP_AT + SNAP;
const CALM = FILLED + 0.55;
const SLIDE = 0.8;
const REST = 1.3;

type Rect = [x: number, y: number, width: number, height: number];
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const inOut = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4);
const glide = (t: number) => 1 - (1 - t) ** 4;

export function LetterFooter() {
	const name = useRef<HTMLParagraphElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const text = name.current;
		const surface = canvas.current;
		const page = surface?.getContext("2d");
		const scratch = document.createElement("canvas");
		const cut = scratch.getContext("2d");
		if (!text || !surface || !page || !cut) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const images = photos.map(() => new Image());
		const glyphs = Array.from({ length: COUNT }, (_, i) => ({
			char: "",
			font: "",
			em: 0,
			x: 0,
			baseline: 0,
			box: [0, 0, 0, 0] as Rect,
			// What it shows, as a photo's index or null for black: where it rests,
			// now, and after the next slide.
			home: inked.has(i) ? null : i,
			now: i as number | null,
			next: null as number | null,
			// When that slide starts, and which way it pushes.
			due: inked.has(i) ? CALM + i * 0.055 : Number.POSITIVE_INFINITY,
			way: 1,
			lift: 0,
			speed: 0,
			kick: 0,
		}));
		type Glyph = (typeof glyphs)[number];
		let under: Glyph | null = null;
		let dealt = 0;
		let lastX = 0;
		let visible = false;
		let ready = false;
		let started = false;
		let frame = 0;
		let last = 0;
		let elapsed = 0;

		function measure() {
			if (!text || !surface || !page || !cut) return;
			const origin = surface.getBoundingClientRect();
			const ratio = Math.min(devicePixelRatio, 3);
			for (const layer of [surface, scratch]) {
				layer.width = Math.round(origin.width * ratio);
				layer.height = Math.round(origin.height * ratio);
			}
			page.scale(ratio, ratio);
			cut.scale(ratio, ratio);
			let i = 0;
			for (const line of text.children) {
				const node = line.firstChild as Text;
				const style = getComputedStyle(line);
				for (let at = 0; at < node.length; at++) {
					const range = document.createRange();
					range.setStart(node, at);
					range.setEnd(node, at + 1);
					const rect = range.getBoundingClientRect();
					const glyph = glyphs[i++];
					glyph.char = node.data[at];
					glyph.em = Number.parseFloat(style.fontSize);
					glyph.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
					cut.font = glyph.font;
					const m = cut.measureText(glyph.char);
					glyph.x = rect.left - origin.left;
					glyph.baseline = rect.top - origin.top + m.fontBoundingBoxAscent;
					glyph.box = [
						glyph.x - m.actualBoundingBoxLeft,
						glyph.baseline - m.actualBoundingBoxAscent,
						m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
						m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
					];
				}
			}
			request();
		}

		function draw(now: number) {
			frame = 0;
			if (!surface || !page) return;
			const dt = last ? Math.min((now - last) / 1000, 0.034) : 0;
			last = now;
			elapsed += dt;
			if (reduced.matches) {
				elapsed = CALM + 9;
				for (const glyph of glyphs) {
					glyph.now = glyph.home;
					glyph.due = Number.POSITIVE_INFINITY;
					glyph.lift = glyph.speed = 0;
				}
			}
			let moving = elapsed < CALM;
			page.clearRect(0, 0, surface.width, surface.height);
			for (const [i, glyph] of glyphs.entries()) {
				const since = elapsed - landing[i];
				if (since < 0) continue;
				if (elapsed >= glyph.due) {
					glyph.speed -= glyph.kick;
					glyph.kick = 0;
				}
				if (elapsed >= glyph.due + SLIDE) {
					glyph.now = glyph.next;
					glyph.next = glyph.home;
					glyph.due =
						glyph.now === glyph.home
							? Number.POSITIVE_INFINITY
							: elapsed + REST;
				}
				// A light spring, so a passing ripple lifts each letter and sets it down.
				glyph.speed += (-150 * glyph.lift - 15 * glyph.speed) * dt;
				glyph.lift += glyph.speed * dt;
				if (
					glyph.due < Number.POSITIVE_INFINITY ||
					Math.abs(glyph.speed) > 0.002
				)
					moving = true;
				paint(glyph, i, since);
			}
			if (moving) request();
			else last = 0;
		}

		function show(photo: number | null, [x, y, width, height]: Rect) {
			if (!cut) return;
			const image = photo === null ? null : images[photo];
			if (photo === null || !image?.naturalWidth) {
				cut.fillRect(x, y, width, height);
				return;
			}
			const [, cx, cy, zoom] = photos[photo];
			const { naturalWidth, naturalHeight } = image;
			const scale =
				Math.min(naturalWidth / width, naturalHeight / height) / zoom;
			const w = width * scale;
			const h = height * scale;
			const left = clamp((cx * naturalWidth - w / 2) / (naturalWidth - w || 1));
			const top = clamp(
				(cy * naturalHeight - h / 2) / (naturalHeight - h || 1),
			);
			cut.drawImage(
				image,
				left * (naturalWidth - w),
				top * (naturalHeight - h),
				w,
				h,
				x,
				y,
				width,
				height,
			);
		}

		function paint(glyph: Glyph, i: number, since: number) {
			if (!page || !cut) return;
			const { box, em, font, char, x, baseline } = glyph;
			// The photo lands as a plain print, then its edges draw in to the letter.
			const print = 1 - inOut(clamp((since - SNAP_AT) / SNAP));
			const land = glide(clamp(since / 0.3));
			const spread = print * em * (0.05 + 0.05 * (i % 3));
			const view: Rect = [
				box[0] - spread,
				box[1] - spread * 1.6,
				box[2] + spread * 2,
				box[3] + spread * 1.8,
			];
			const [vx, vy, vw, vh] = view;
			cut.save();
			cut.beginPath();
			cut.clearRect(vx - 1, vy - 1, vw + 2, vh + 2);
			cut.rect(vx, vy, vw, vh);
			cut.clip();
			cut.font = font;
			cut.lineJoin = "round";
			cut.fillStyle = cut.strokeStyle = "black";
			if (print === 1) cut.fillRect(...view);
			else {
				cut.fillText(char, x, baseline);
				if (print) {
					cut.lineWidth = 2 * Math.hypot(vw, vh) * print ** 1.5;
					cut.strokeText(char, x, baseline);
				}
			}
			cut.globalCompositeOperation = "source-atop";
			const slide = glide(clamp((elapsed - glyph.due) / SLIDE));
			const push = slide * glyph.way * vw;
			// Flash one of the photos no letter starts with, so none shows twice.
			const early =
				since < CUT ? COUNT + (i % (photos.length - COUNT)) : glyph.now;
			show(early, [vx + push, vy, vw, vh]);
			if (slide) show(glyph.next, [vx + push - glyph.way * vw, vy, vw, vh]);
			cut.restore();

			const k = cut.getTransform().a;
			const drop = (1 - land) * em * -0.12 + glyph.lift * em;
			page.globalAlpha = clamp(since / 0.06);
			page.drawImage(
				scratch,
				(vx - 1) * k,
				(vy - 1) * k,
				(vw + 2) * k,
				(vh + 2) * k,
				vx - 1,
				vy - 1 + drop,
				vw + 2,
				vh + 2,
			);
			page.globalAlpha = 1;
		}

		function request() {
			if (visible && ready && started && !frame)
				frame = requestAnimationFrame(draw);
		}

		// Letters within reach take a passing photo, nearest first, then settle back.
		function ripple(x: number, y: number, reach: number, way: number) {
			for (const glyph of glyphs) {
				const dx = glyph.box[0] + glyph.box[2] / 2 - x;
				const dy = glyph.box[1] + glyph.box[3] / 2 - y;
				const far = Math.hypot(dx, dy) / glyph.em;
				if (far > reach) continue;
				// Leave letters that are sliding, or about to.
				if (glyph.due <= elapsed) continue;
				if (glyph.next !== glyph.home && glyph.due < Number.POSITIVE_INFINITY)
					continue;
				glyph.next = guests[dealt++ % guests.length];
				glyph.due = elapsed + far * 0.17;
				glyph.way = way || Math.sign(dx) || 1;
				glyph.kick = 0.95 * (1 - (0.7 * far) / reach);
			}
			request();
		}
		function point(e: PointerEvent) {
			if (!surface || elapsed < CALM || reduced.matches) return;
			const origin = surface.getBoundingClientRect();
			const x = e.clientX - origin.left;
			const y = e.clientY - origin.top;
			const way = Math.sign(x - lastX);
			lastX = x;
			if (e.type === "pointerdown") return ripple(x, y, 5, 0);
			const over =
				glyphs.find(
					({ box }) =>
						x >= box[0] &&
						x < box[0] + box[2] &&
						y >= box[1] &&
						y < box[1] + box[3],
				) ?? null;
			if (over && over !== under) ripple(x, y, 0.75, way);
			under = over;
		}

		// Fetch the photos and hide the plain text shortly before the name arrives.
		const near = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				near.disconnect();
				const loads = images.map((image, i) => {
					image.src = `/orbit/${photos[i][0]}.webp`;
					// A photo that arrives late still replaces its black letter.
					return image.decode().then(request, () => {});
				});
				const patience = new Promise((done) => setTimeout(done, 2500));
				text.style.color = "transparent";
				Promise.race([
					Promise.all([...loads, document.fonts.ready]),
					patience,
				]).then(() => {
					ready = true;
					measure();
				});
			},
			{ rootMargin: "1200px" },
		);
		near.observe(text);
		const seen = new IntersectionObserver(
			([entry]) => {
				visible = entry.isIntersecting;
				started ||= entry.intersectionRatio > 0.4;
				last = 0;
				if (visible) request();
				else {
					cancelAnimationFrame(frame);
					frame = 0;
				}
			},
			{ threshold: [0, 0.42] },
		);
		seen.observe(text);
		const sizing = new ResizeObserver(measure);
		sizing.observe(surface);
		text.addEventListener("pointermove", point);
		text.addEventListener("pointerdown", point);
		reduced.addEventListener("change", request);
		return () => {
			near.disconnect();
			seen.disconnect();
			sizing.disconnect();
			cancelAnimationFrame(frame);
			text.removeEventListener("pointermove", point);
			text.removeEventListener("pointerdown", point);
			reduced.removeEventListener("change", request);
			text.style.color = "";
		};
	}, []);

	return (
		<footer className="border-t border-border pb-[env(safe-area-inset-bottom)]">
			<div className="flex items-start justify-between gap-6 px-4 md:px-10 pt-5 md:pt-7 text-sm text-neutral-600">
				<div>
					<a
						href="mailto:hey@chelseacommons.co"
						className="hover:text-black transition-colors"
					>
						hey@chelseacommons.co
					</a>
					<p>New York and San Francisco</p>
				</div>
				<div className="flex gap-4 md:gap-6">
					<Link to="/privacy" className="hover:text-black transition-colors">
						Privacy
					</Link>
					<Link to="/terms" className="hover:text-black transition-colors">
						Terms
					</Link>
					<a
						href="https://www.linkedin.com/company/the-chelsea-commons/"
						target="_blank"
						rel="noopener noreferrer"
						className="hover:text-black transition-colors"
					>
						LinkedIn
					</a>
				</div>
			</div>
			<div className="letter-name relative touch-pan-y touch-pinch-zoom select-none">
				<p ref={name}>
					<span>Chelsea</span> <span>Commons</span>
				</p>
				<canvas
					ref={canvas}
					aria-hidden
					className="pointer-events-none absolute inset-0 size-full"
				/>
			</div>
		</footer>
	);
}
