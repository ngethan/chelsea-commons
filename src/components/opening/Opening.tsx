import { useEffect, useRef, useState } from "react";
import { Headline } from "../Headline";
import { PhotoOrbit } from "../PhotoOrbit";
import { OPENINGS, type Stage } from "./openings";
import { PATIENCE } from "./pick";
import { show } from "./show";

const SKIPS = ["scroll", "wheel", "pointerdown", "keydown"] as const;
/** The longest an opening waits for its photos before the page goes without. */
const PHOTOS = 1100;

/** The first thing a visitor sees, on whichever public page they land. */
export function Opening() {
	const [chosen, setChosen] = useState(0);
	const [home, setHome] = useState(false);
	const stage = useRef<HTMLDivElement>(null);
	useEffect(() => {
		setHome(location.pathname === "/");
		setChosen(Number(document.documentElement.dataset.intro ?? 0));
	}, []);
	useEffect(() => {
		if (!chosen || !stage.current) return;
		return play(chosen, stage.current, () => setChosen(0));
	}, [chosen]);
	if (!chosen) return null;
	return (
		<div
			ref={stage}
			aria-hidden="true"
			inert
			className="fixed top-0 inset-x-0 h-[var(--stable-vh,100svh)] z-(--z-splash) pointer-events-none"
		>
			{chosen === 2 && (
				<div
					data-ink
					className="invisible absolute inset-0 grid place-items-center min-h-[540px] bg-[#0652de] bg-[url(/print/paper.webp)] bg-size-[320px] text-white"
				>
					<Headline as="div" />
				</div>
			)}
			{/* Home has its own ring, and the opening moves that one. */}
			{chosen > 2 && !home && <PhotoOrbit />}
		</div>
	);
}

function play(chosen: number, stage: HTMLElement, done: () => void) {
	const root = document.documentElement;
	const main = document.querySelector("main");
	const began = Number(root.dataset.introAt);
	const touched = new Map<HTMLElement, Set<string>>();
	const set: Stage["set"] = (el, styles) => {
		if (!(el instanceof HTMLElement)) return;
		const names = touched.get(el) ?? new Set();
		touched.set(el, names);
		for (const name of Object.keys(styles)) names.add(name);
		Object.assign(el.style, styles);
	};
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
		document.querySelector("header .rsvp")?.removeAttribute("data-pressed");
		show.shot = null;
		delete root.dataset.intro;
		delete root.dataset.playing;
		done();
	}
	/** React can mount twice, so only a started opening is used up by leaving. */
	function leave() {
		if (show.shot || "playing" in root.dataset) end();
		over = true;
	}
	function skip() {
		show.skipped = true;
		end();
	}
	const photos = Array.from(
		document.querySelectorAll<HTMLImageElement>("[data-ring] img"),
	);
	let ready = 0;
	const loading = photos.map((photo) =>
		photo.decode().then(
			() => {
				ready++;
			},
			() => {},
		),
	);
	const enough = new Promise((resolve) =>
		setTimeout(resolve, began + PHOTOS - performance.now()),
	);
	Promise.all([
		document.fonts.ready,
		// The first two are type and ink, and can start without them.
		chosen > 2 && Promise.race([Promise.all(loading), enough]),
	]).then(() => {
		if (over) return;
		const late = performance.now() - began > PATIENCE;
		const bare = chosen > 2 && ready < photos.length * 0.8;
		if (!main || late || bare || scrollY > 1) return skip();
		const hero = main.querySelector<HTMLElement>("[data-hero]");
		const opening = OPENINGS[chosen - 1]({
			hero,
			header: document.querySelector("header"),
			main,
			ink: stage.querySelector("[data-ink]"),
			width: root.clientWidth,
			height: hero?.clientHeight ?? stage.clientHeight,
			set,
		});
		Object.assign(show, {
			shot: opening.shot ?? null,
			skipped: false,
			time: 0,
			last: 0,
		});
		try {
			sessionStorage.setItem("cc-intro", "1");
		} catch {}
		for (const name of SKIPS)
			window.addEventListener(name, skip, { passive: true });
		opening.frame(0);
		root.dataset.playing = "";
		frame = requestAnimationFrame(function draw(now) {
			const t = show.clock(now);
			if (t >= opening.length) return end();
			opening.frame(t);
			frame = requestAnimationFrame(draw);
		});
	});
	return leave;
}
