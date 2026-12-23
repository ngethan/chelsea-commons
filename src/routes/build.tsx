import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Navbar } from "../components/Navbar";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/build")({
	head: () =>
		buildSeoTags({
			title: "Chelsea Capital",
			description:
				"We are first believers in the most ambitious students across the world.",
			path: "/build",
		}),
	component: BuildPage,
});

const STREAM = "CHELSEACOMMONS";
const WORD = "BUILD";
const FPS = 30;
const REVEAL = 0.7;
const GLOW_RADIUS = 60;
const RIPPLE_MS = 700;
const RIPPLE_BAND = 22;

const CORNERS: [number, number][] = [
	[-1, -1],
	[1, -1],
	[1, 1],
	[-1, 1],
];

type Ripple = {
	x: number;
	y: number;
	t0: number;
	radius: number;
	phase: number;
};

type WordBitmap = {
	alpha: Uint8ClampedArray;
	width: number;
	height: number;
};

type Grid = {
	width: number;
	height: number;
	cellW: number;
	cellH: number;
	cols: number;
	rows: number;
	word: WordBitmap | null;
	sprites: HTMLCanvasElement[];
	glow: Float32Array;
	grain: Float32Array;
	grit: Float32Array;
};

function blurAlpha(
	alpha: Uint8ClampedArray,
	width: number,
	height: number,
	radius: number,
) {
	const r = Math.max(1, Math.round(radius));
	const tmp = new Float32Array(alpha.length);
	const n = 2 * r + 1;
	for (let y = 0; y < height; y++) {
		let sum = 0;
		for (let x = -r; x <= r; x++)
			sum += alpha[y * width + Math.min(width - 1, Math.max(0, x))];
		for (let x = 0; x < width; x++) {
			tmp[y * width + x] = sum / n;
			const out = Math.max(0, x - r);
			const inn = Math.min(width - 1, x + r + 1);
			sum += alpha[y * width + inn] - alpha[y * width + out];
		}
	}
	for (let x = 0; x < width; x++) {
		let sum = 0;
		for (let y = -r; y <= r; y++)
			sum += tmp[Math.min(height - 1, Math.max(0, y)) * width + x];
		for (let y = 0; y < height; y++) {
			alpha[y * width + x] = sum / n;
			const out = Math.max(0, y - r);
			const inn = Math.min(height - 1, y + r + 1);
			sum += tmp[inn * width + x] - tmp[out * width + x];
		}
	}
}

function renderWord(
	targetWidth: number,
	font: string,
	blur: number,
): WordBitmap | null {
	const off = document.createElement("canvas");
	const ctx = off.getContext("2d");
	if (!ctx) return null;
	ctx.font = `italic 900 100px ${font}`;
	ctx.letterSpacing = "6px";
	const size = (100 * targetWidth) / ctx.measureText(WORD).width;
	off.width = Math.ceil(targetWidth * 1.1);
	off.height = Math.ceil(size * 1.2);
	ctx.font = `italic 900 ${size}px ${font}`;
	ctx.letterSpacing = `${Math.round(size * 0.06)}px`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#000";
	ctx.fillText(WORD, off.width / 2, off.height / 2);
	const { data } = ctx.getImageData(0, 0, off.width, off.height);
	const alpha = new Uint8ClampedArray(off.width * off.height);
	for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
	blurAlpha(alpha, off.width, off.height, blur);
	return { alpha, width: off.width, height: off.height };
}

function renderSprites(
	cellW: number,
	cellH: number,
	ink: string,
	font: string,
): HTMLCanvasElement[] {
	const dpr = window.devicePixelRatio || 1;
	return Array.from(STREAM, (ch) => {
		const c = document.createElement("canvas");
		c.width = Math.ceil(cellW * dpr);
		c.height = Math.ceil(cellH * dpr);
		const g = c.getContext("2d");
		if (!g) return c;
		g.setTransform(dpr, 0, 0, dpr, 0, 0);
		g.font = `500 ${Math.round(cellW * 0.8)}px ${font}`;
		g.textAlign = "center";
		g.textBaseline = "middle";
		g.fillStyle = ink;
		g.fillText(ch, cellW / 2, cellH / 2);
		return c;
	});
}

function makeGrid(
	width: number,
	height: number,
	ink: string,
	font: string,
): Grid {
	const cellW = width < 640 ? 7 : 9;
	const cellH = Math.round(cellW * 1.25);
	const cols = Math.ceil(width / cellW);
	const rows = Math.ceil(height / cellH);
	return {
		width,
		height,
		cellW,
		cellH,
		cols,
		rows,
		word: renderWord(width * 0.82, font, cellW / 2),
		sprites: renderSprites(cellW, cellH, ink, font),
		glow: new Float32Array(cols * rows),
		grain: Float32Array.from({ length: cols * rows }, () => Math.random()),
		grit: Float32Array.from({ length: cols * rows }, () => Math.random()),
	};
}

function splash(
	g: Grid,
	x: number,
	y: number,
	inner: number,
	band: number,
	strength: number,
	phase: number,
) {
	const { cellW, cellH, cols, rows, glow, grain, grit } = g;
	const scatter = band * 0.9;
	const outer = inner * 1.2 + band + scatter;
	const c0 = Math.max(0, Math.floor((x - outer) / cellW));
	const c1 = Math.min(cols - 1, Math.ceil((x + outer) / cellW));
	const r0 = Math.max(0, Math.floor((y - outer) / cellH));
	const r1 = Math.min(rows - 1, Math.ceil((y + outer) / cellH));
	for (let r = r0; r <= r1; r++) {
		const dy = r * cellH + cellH / 2 - y;
		for (let c = c0; c <= c1; c++) {
			const dx = c * cellW + cellW / 2 - x;
			const i = r * cols + c;
			const d = Math.sqrt(dx * dx + dy * dy) + (grain[i] - 0.5) * 2 * scatter;
			const a = Math.atan2(dy, dx);
			const edge =
				inner *
				(1 + 0.14 * Math.sin(3 * a + phase) + 0.08 * Math.sin(7 * a - phase));
			const k = 1 - Math.abs(d - edge) / band;
			if (k <= 0) continue;
			glow[i] = Math.max(glow[i], k * k * strength * (0.35 + 0.65 * grit[i]));
		}
	}
}

function planeAxes(t: number, reduce: boolean) {
	const yaw = reduce ? 0 : 0.28 * Math.sin(t * 0.00045);
	const pitch = reduce ? 0 : 0.22 * Math.sin(t * 0.00031 + 1.3);
	const roll = reduce ? 0 : 0.14 * Math.sin(t * 0.00026 + 2.6);
	const cy = Math.cos(yaw);
	const sy = Math.sin(yaw);
	const cx = Math.cos(pitch);
	const sx = Math.sin(pitch);
	const ux0 = cy;
	const uy0 = 0;
	const uz0 = -sy;
	const vx0 = sy * sx;
	const vy0 = cx;
	const vz0 = cy * sx;
	const cr = Math.cos(roll);
	const sr = Math.sin(roll);
	return {
		ux: cr * ux0 + sr * vx0,
		uy: cr * uy0 + sr * vy0,
		uz: cr * uz0 + sr * vz0,
		vx: cr * vx0 - sr * ux0,
		vy: cr * vy0 - sr * uy0,
		vz: cr * vz0 - sr * uz0,
		nx: sy * cx,
		ny: -sx,
		nz: cy * cx,
	};
}

function drawFrame(
	ctx: CanvasRenderingContext2D,
	g: Grid,
	t: number,
	reduce: boolean,
) {
	const { width, height, cellW, cellH, cols, rows, sprites, glow } = g;
	if (!g.word) return;
	const { ux, uy, uz, vx, vy, vz, nx, ny, nz } = planeAxes(t, reduce);
	const camZ = -width * 1.05;
	const originX = width / 2;
	const originY = height * 0.46;
	const { alpha, width: bw, height: bh } = g.word;
	const denomC = camZ * nz;

	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	for (const [cu, cv] of CORNERS) {
		const u = (cu * bw) / 2;
		const v = (cv * bh) / 2;
		const X = u * ux + v * vx;
		const Y = u * uy + v * vy;
		const Z = u * uz + v * vz;
		const k = -camZ / (Z - camZ);
		minX = Math.min(minX, X * k + originX);
		maxX = Math.max(maxX, X * k + originX);
		minY = Math.min(minY, Y * k + originY);
		maxY = Math.max(maxY, Y * k + originY);
	}
	const c0 = Math.max(0, Math.floor(minX / cellW) - 1);
	const c1 = Math.min(cols - 1, Math.ceil(maxX / cellW) + 1);
	const r0 = Math.max(0, Math.floor(minY / cellH) - 1);
	const r1 = Math.min(rows - 1, Math.ceil(maxY / cellH) + 1);

	ctx.clearRect(0, 0, width, height);

	for (let r = r0; r <= r1; r++) {
		for (let c = c0; c <= c1; c++) {
			const px = c * cellW + cellW / 2 - originX;
			const py = r * cellH + cellH / 2 - originY;
			const d = px * nx + py * ny - camZ * nz;
			if (Math.abs(d) < 1e-6) continue;
			const tt = -denomC / d;
			if (tt <= 0) continue;
			const X = px * tt;
			const Y = py * tt;
			const Z = camZ + (0 - camZ) * tt;
			const u = X * ux + Y * uy + Z * uz + bw / 2;
			const v = X * vx + Y * vy + Z * vz + bh / 2;
			if (u < 0 || v < 0 || u >= bw || v >= bh) continue;
			const cov = alpha[(v | 0) * bw + (u | 0)] / 255;
			const edge = Math.min(1, Math.max(0, (cov - 0.12) / 0.45));
			if (edge <= 0) continue;
			const i = r * cols + c;
			const near = -camZ / (Z - camZ);
			const size = 1 + (near - 1) * 2.4;
			const tone = Math.min(1, Math.max(0.3, 1 + (near - 1) * 3.2));
			ctx.globalAlpha = Math.max(edge * tone, glow[i]);
			const w = cellW * size;
			const h = cellH * size;
			ctx.drawImage(
				sprites[i % STREAM.length],
				c * cellW + (cellW - w) / 2,
				r * cellH + (cellH - h) / 2,
				w,
				h,
			);
			glow[i] = 0;
		}
	}

	for (let i = 0; i < glow.length; i++) {
		const reveal = glow[i];
		if (reveal <= 0.01) continue;
		ctx.globalAlpha = reveal;
		const c = i % cols;
		const r = (i - c) / cols;
		ctx.drawImage(
			sprites[i % STREAM.length],
			c * cellW,
			r * cellH,
			cellW,
			cellH,
		);
	}
	ctx.globalAlpha = 1;
}

const GLOW_HOLD_MS = 350;

function LetterField() {
	const ref = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = ref.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		const styles = getComputedStyle(document.documentElement);
		const ink = styles.getPropertyValue("--foreground").trim() || "#000";
		const font = styles.getPropertyValue("--font-sans").trim() || "sans-serif";
		const reduce = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;

		let grid: Grid | null = null;
		let pointer: { x: number; y: number } | null = null;
		let lastMove = 0;
		let lastRipple: { x: number; y: number } | null = null;
		let ripples: Ripple[] = [];

		const draw = (t: number) => {
			if (document.hidden || !grid) return;
			grid.glow.fill(0);
			const hold = pointer ? 1 - (t - lastMove) / GLOW_HOLD_MS : 0;
			if (pointer && hold > 0) {
				splash(grid, pointer.x, pointer.y, 0, GLOW_RADIUS, REVEAL * hold, 0);
			}
			ripples = ripples.filter((rp) => t - rp.t0 < RIPPLE_MS);
			for (const rp of ripples) {
				const age = (t - rp.t0) / RIPPLE_MS;
				const ease = 1 - (1 - age) * (1 - age);
				splash(
					grid,
					rp.x,
					rp.y,
					ease * rp.radius,
					RIPPLE_BAND,
					REVEAL * (1 - age),
					rp.phase,
				);
			}
			drawFrame(ctx, grid, t, reduce);
		};

		const layout = () => {
			const dpr = window.devicePixelRatio || 1;
			const width = window.innerWidth;
			const height = window.innerHeight;
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			canvas.style.width = `${width}px`;
			canvas.style.height = `${height}px`;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			grid = makeGrid(width, height, ink, font);
			draw(0);
		};

		const onMove = (e: PointerEvent) => {
			pointer = { x: e.clientX, y: e.clientY };
			lastMove = performance.now();
			if (reduce) return;
			const moved = lastRipple
				? Math.hypot(e.clientX - lastRipple.x, e.clientY - lastRipple.y)
				: Number.POSITIVE_INFINITY;
			if (moved < 18) return;
			lastRipple = pointer;
			ripples.push({
				...pointer,
				t0: performance.now(),
				radius: 70 + Math.random() * 50,
				phase: Math.random() * Math.PI * 2,
			});
		};
		const onDown = (e: PointerEvent) => {
			if (reduce) return;
			ripples.push({
				x: e.clientX,
				y: e.clientY,
				t0: performance.now(),
				radius: 220,
				phase: Math.random() * Math.PI * 2,
			});
		};
		const onLeave = () => {
			pointer = null;
		};

		let frame = 0;
		let disposed = false;
		let lastDraw = Number.NEGATIVE_INFINITY;
		let staticDrawn = false;
		const loop = (t: number) => {
			if (disposed) return;
			frame = window.requestAnimationFrame(loop);
			if (t - lastDraw < 1000 / FPS - 2) return;
			const idle =
				reduce && ripples.length === 0 && t - lastMove > GLOW_HOLD_MS;
			if (idle && staticDrawn) return;
			staticDrawn = idle;
			lastDraw = t;
			draw(t);
		};

		document.fonts.ready.then(() => {
			if (disposed) return;
			layout();
			frame = window.requestAnimationFrame(loop);
		});
		window.addEventListener("resize", layout);
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerdown", onDown);
		document.addEventListener("pointerleave", onLeave);
		return () => {
			disposed = true;
			window.cancelAnimationFrame(frame);
			window.removeEventListener("resize", layout);
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerdown", onDown);
			document.removeEventListener("pointerleave", onLeave);
		};
	}, []);

	return (
		<div
			aria-hidden="true"
			className="fixed inset-0 pointer-events-none select-none"
			style={{
				maskImage:
					"linear-gradient(to bottom, black 0%, black 78%, transparent 100%)",
				WebkitMaskImage:
					"linear-gradient(to bottom, black 0%, black 78%, transparent 100%)",
			}}
		>
			<canvas ref={ref} />
		</div>
	);
}

function BuildPage() {
	return (
		<div className="relative min-h-[100svh] bg-background text-foreground">
			<Navbar className="relative z-10" />
			<main>
				<h1 className="sr-only">Build</h1>
				<LetterField />
				<div className="fixed inset-x-0 bottom-0 px-4 md:px-10 pb-[max(2rem,env(safe-area-inset-bottom))] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
					<p className="text-base leading-snug text-foreground lg:whitespace-nowrap">
						We are first believers in the most ambitious students across the
						world.
					</p>
					<nav
						aria-label="Build"
						className="flex items-center gap-3 text-base text-foreground"
					>
						<Link to="/" className="no-underline hover:text-muted-foreground">
							Home
						</Link>
						<span aria-hidden="true" className="text-muted-foreground">
							·
						</span>
						<a
							href="https://www.linkedin.com/company/the-chelsea-commons/"
							target="_blank"
							rel="noopener noreferrer"
							className="no-underline hover:text-muted-foreground"
						>
							LinkedIn
						</a>
						<span aria-hidden="true" className="text-muted-foreground">
							·
						</span>
						<a
							href="mailto:hey@chelseacommons.co"
							className="no-underline hover:text-muted-foreground"
						>
							Contact
						</a>
					</nav>
				</div>
			</main>
		</div>
	);
}
