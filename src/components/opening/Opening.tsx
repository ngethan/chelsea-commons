import { useEffect, useRef, useState } from "react";
import { shortDate } from "../../lib/lumaEvents";
import { PhotoOrbit } from "../PhotoOrbit";
import { photos } from "../heroPhotos";
import { SPOT, loadCycle, startCycle, turnAt } from "./cycle";
import { PATIENCE } from "./pick";
import { openRing } from "./ring";
import { show } from "./show";

const SKIPS = ["scroll", "wheel", "pointerdown", "keydown"] as const;
/** The longest it waits for photos, from first paint. Then it uses what it has. */
const PHOTOS = 1100;
const FEWEST = 5;
/** The most frames it spends painting under the cover before it starts. */
const WARM_UP = 15;

/** The first thing a visitor sees, on whichever public page they land. */
export function Opening() {
	const [playing, setPlaying] = useState(false);
	const [home, setHome] = useState(false);
	const stage = useRef<HTMLDivElement>(null);
	useEffect(() => {
		setHome(location.pathname === "/");
		setPlaying(document.documentElement.dataset.intro !== undefined);
	}, []);
	useEffect(() => {
		if (!playing || !stage.current) return;
		return play(stage.current, () => setPlaying(false));
	}, [playing]);
	if (!playing) return null;
	return (
		<div
			ref={stage}
			aria-hidden="true"
			inert
			className="fixed top-0 inset-x-0 h-[var(--stable-vh,100svh)] min-h-[540px] z-(--z-splash) pointer-events-none"
		>
			{/* Home has its own ring, and the opening moves that one. */}
			{!home && <PhotoOrbit />}
			<canvas
				style={{ width: SPOT.w, height: SPOT.h }}
				className="invisible absolute top-1/2 left-1/2 -translate-1/2 rounded-[5px]"
			/>
			{/* Where the ring's own date is, which takes over from the last photo. */}
			<time
				style={{ marginLeft: -SPOT.w / 2, marginTop: SPOT.h / 2 }}
				className="photo-day top-1/2 left-1/2"
			/>
		</div>
	);
}

function play(stage: HTMLElement, done: () => void) {
	const root = document.documentElement;
	const main = document.querySelector("main");
	const canvas = stage.querySelector("canvas");
	const date = stage.querySelector(":scope > time");
	const began = Number(root.dataset.introAt);
	const touched = new Map<HTMLElement, Set<string>>();
	function set(el: Element | null | undefined, styles: Record<string, string>) {
		if (!(el instanceof HTMLElement)) return;
		const names = touched.get(el) ?? new Set();
		touched.set(el, names);
		for (const name of Object.keys(styles)) names.add(name);
		Object.assign(el.style, styles);
	}
	let frame = 0;
	let over = false;
	/** Hands the page back exactly as it was. */
	function end() {
		if (over) return;
		over = true;
		cancelAnimationFrame(frame);
		for (const name of SKIPS) window.removeEventListener(name, skip);
		for (const [el, names] of touched)
			for (const name of names) Object.assign(el.style, { [name]: "" });
		show.shot = null;
		delete root.dataset.intro;
		delete root.dataset.playing;
		done();
	}
	/** React can mount twice, so only a started opening is used up by leaving. */
	function leave() {
		if (show.shot) end();
		over = true;
	}
	function skip() {
		show.skipped = true;
		end();
	}
	const loading = loadCycle();
	const enough = new Promise((resolve) =>
		setTimeout(resolve, began + PHOTOS - performance.now()),
	);
	Promise.all([
		document.fonts.ready,
		Promise.race([loading.done, enough]),
	]).then(() => {
		if (over) return;
		const late = performance.now() - began > PATIENCE;
		const ready = loading.ready();
		if (!main || !canvas || late || ready.length < FEWEST || scrollY > 1)
			return skip();
		const cycle = startCycle(canvas, ready);
		const hero = main.querySelector<HTMLElement>("[data-hero]");
		const opening = openRing({
			hero,
			header: document.querySelector("header"),
			main,
			width: root.clientWidth,
			height: hero?.clientHeight ?? stage.clientHeight,
			from: { id: cycle.last, box: SPOT },
			set,
		});
		Object.assign(show, {
			// Until its turn, the ring waits under the cycle as the last photo.
			shot: (i: number, t: number) => opening.shot(i, t - cycle.length),
			skipped: false,
			time: 0,
			// Stops the clock until the first cut can land on time.
			last: Number.POSITIVE_INFINITY,
		});
		try {
			sessionStorage.setItem("cc-intro", "1");
		} catch {}
		for (const name of SKIPS)
			window.addEventListener(name, skip, { passive: true });
		function draw(t: number) {
			cycle.draw(t);
			const up = turnAt(t, ready.length);
			const day = photos.find(([id]) => id === ready[up].id)?.[4];
			const text = day && up < ready.length - 1 ? shortDate(day) : "";
			if (date && date.textContent !== text) date.textContent = text;
			opening.frame(t - cycle.length);
		}
		draw(0);
		let before = 0;
		let quick = 0;
		let frames = 0;
		frame = requestAnimationFrame(function warm(now) {
			quick = before && now - before < 25 ? quick + 1 : 0;
			before = now;
			frames++;
			const start = quick >= 2 || frames >= WARM_UP;
			if (start) {
				show.last = 0;
				root.dataset.playing = "";
			}
			frame = requestAnimationFrame(start ? next : warm);
		});
		function next(now: number) {
			const t = show.clock(now);
			if (t >= cycle.length + opening.length) return end();
			draw(t);
			frame = requestAnimationFrame(next);
		}
	});
	return leave;
}
