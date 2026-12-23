/**
 * Runs the film. Scrolling chooses the scene; the cut between two scenes then
 * plays in its own time, forwards or backwards, so it lands the same way
 * whether the visitor nudges the page or throws it. Inside a scene, scrolling
 * drives the movement directly.
 */
import { createRenderer } from "./gl";
import { PHOTOS, type Rgb } from "./photos";
import {
	BLANK,
	CLOSING,
	CUTS,
	type Context,
	type Ground,
	JUMP,
	NAME,
	OPENING,
	OPENING_END,
	POOL,
	SCENES,
	TWELVE,
	type Tile,
	blankSide,
	clamp,
	groundAt,
	groundOf,
	hold,
	irisFull,
	jump,
	lerp,
	move,
	opening,
	outExpo,
	wheelTurn,
} from "./score";

const [HERO, RING, WHEEL, PARTNERS, END] = SCENES.map((_, i) => i);

/** Scroll length of each scene but the last, in screens. */
const LENGTHS = [0.7, 1, 2.6, 1];

/** How long before a cut ends its scene's words start to arrive. */
const LEAD_IN = [0, 0.45, 0.4, 0.4, 0.74];

/** Where on the wheel scrolling starts; it always ends on the empty frame. */
const FIRST = 5;

const SEEN = "chelsea-film-seen";

type Cut =
	| { kind: "move"; at: number; s: number; rate: number }
	| { kind: "jump"; to: number; s: number; from: Tile[]; ground: Rgb };

const css = ([r, g, b]: Rgb) =>
	`rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

export function direct(root: HTMLElement, stage: HTMLElement) {
	const one = <T extends HTMLElement = HTMLElement>(selector: string) =>
		root.querySelector(selector) as T;
	const all = (selector: string) => [
		...root.querySelectorAll<HTMLElement>(selector),
	];

	const canvas = document.createElement("canvas");
	stage.append(canvas);
	const renderer = createRenderer(canvas);
	if (!renderer) {
		canvas.remove();
		return null;
	}

	const scenes = SCENES.map((name) => one(`[data-scene="${name}"]`));
	const letters = all("[data-letter]");
	const endLetters = all("[data-end-letter]");
	const title = one("[data-title]");
	const ambition = one("[data-ambition]");
	const track = one("[data-track]");
	const frameText = one("[data-frame]");
	const pauseButton = one<HTMLButtonElement>("[data-pause]");

	const c: Context = {
		w: 1,
		h: 1,
		full: 1,
		time: 0,
		local: SCENES.map(() => 0),
		slots: letters.map(() => ({ x: 0, y: 0, w: 1, h: 1 })),
		flips: Array(TWELVE).fill(0),
		ends: endLetters.map(() => ({ x: 0, y: 0, w: 1, h: 1 })),
		endFlips: Array(NAME).fill(0),
		reel: FIRST,
		spin: 0,
		turn: 0,
	};

	let starts: number[] = [];
	let scene = 0;
	let cut: Cut | null = null;
	let clock = 0;
	let started = false;
	let paused = false;
	let previous: Tile[] = [];
	let last = 0;
	let frame = 0;
	let density = 1;
	let slow = 0;

	/* ------------------------------------------------------------- layout */

	function slotOf(el: HTMLElement) {
		const box = el.getBoundingClientRect();
		const size = Number.parseFloat(getComputedStyle(el).fontSize);
		return {
			x: box.left + box.width / 2,
			y: box.top + box.height / 2 + size * 0.02,
			w: Math.max(box.width * 0.94, size * 0.3),
			h: size * 0.86,
		};
	}

	function layout() {
		c.w = root.clientWidth;
		c.h = scenes[HERO].clientHeight;
		c.full = stage.clientHeight;
		renderer?.resize(c.w, c.full, density);

		const lift = root.style.getPropertyValue("--lift");
		root.style.setProperty("--lift", "0");
		c.slots = letters.map(slotOf);
		c.ends = endLetters.map(slotOf);
		root.style.setProperty("--lift", lift);
		root.style.setProperty("--blank", `${blankSide(c)}px`);

		starts = [0];
		for (const length of LENGTHS)
			starts.push(starts[starts.length - 1] + length * c.h);
		// One screen to show the last scene, and a little to rest on it.
		track.style.height = `${starts[END] + c.h * 1.3}px`;
	}

	function sceneAt(y: number) {
		let found = 0;
		for (let k = 1; k < starts.length; k++) if (y >= starts[k] - 1) found = k;
		return found;
	}

	function followScroll(ease: number) {
		const y = window.scrollY;
		for (let k = 0; k < SCENES.length; k++) {
			const until = starts[k + 1] ?? starts[k] + c.h * 0.3;
			const target = clamp((y - starts[k]) / (until - starts[k]));
			c.local[k] = lerp(c.local[k], target, ease);
		}
	}

	/* --------------------------------------------------------------- cuts */

	function advance(dt: number, tiles: () => Tile[], ground: () => Rgb) {
		const wanted = sceneAt(window.scrollY);
		if (cut?.kind === "move") {
			const { at } = cut;
			const forward = wanted > at;
			const beyond = forward ? wanted - at - 1 : at - wanted;
			if (beyond > 1) {
				cut = {
					kind: "jump",
					to: wanted,
					s: 0,
					from: tiles(),
					ground: ground(),
				};
				return;
			}
			const rate = (forward ? 1 : -1) * (beyond > 0 ? 1.7 : 1);
			cut.rate = lerp(cut.rate, rate, 1 - Math.exp(-dt * 16));
			cut.s += cut.rate * dt;
			if (cut.s >= CUTS[at] || cut.s <= 0) {
				scene = cut.s <= 0 ? at : at + 1;
				cut = null;
			}
			return;
		}
		if (cut?.kind === "jump") {
			cut.s += dt;
			if (cut.s >= JUMP) {
				scene = cut.to;
				cut = null;
			}
			return;
		}
		if (wanted === scene) return;
		if (Math.abs(wanted - scene) > 1)
			cut = { kind: "jump", to: wanted, s: 0, from: tiles(), ground: ground() };
		else if (wanted > scene) cut = { kind: "move", at: scene, s: 0, rate: 1 };
		else cut = { kind: "move", at: wanted, s: CUTS[wanted], rate: -1 };
	}

	function currentTiles(): Tile[] {
		return Array.from({ length: POOL }, (_, i) => {
			if (cut?.kind === "move") return move(cut.at, cut.s, i, c);
			if (cut?.kind === "jump")
				return jump(cut.from[i], hold(cut.to, i, c), cut.s, i);
			return scene === HERO && clock < OPENING_END
				? opening(i, clock, c)
				: hold(scene, i, c);
		});
	}

	function currentGround(): Ground {
		if (cut?.kind === "move") return groundAt(cut.at, cut.s, c);
		if (cut?.kind === "jump") {
			const to = groundOf(cut.to);
			const r = irisFull(c) * clamp((cut.s - 0.08) / 0.5) ** 2.2;
			return r >= irisFull(c)
				? { base: to }
				: { base: cut.ground, iris: { color: to, r } };
		}
		return { base: groundOf(scene) };
	}

	function isOn(k: number) {
		if (cut?.kind === "move") {
			if (k === cut.at) return cut.s < 0.08;
			return k === cut.at + 1 && cut.s > CUTS[cut.at] - LEAD_IN[k];
		}
		if (cut?.kind === "jump") return k === cut.to && cut.s > JUMP - 0.2;
		return k === scene;
	}

	/* ------------------------------------------------------- letters */

	let hover = -1;
	let idleLetter = 4;
	let idleClock = 0;

	/** Now and then one letter shows its photo for a moment. */
	function idles(i: number) {
		return hover === i || (hover < 0 && idleLetter === i && idleClock < 1);
	}

	function playLetters(dt: number) {
		idleClock = cut || clock < OPENING_END ? 1 : idleClock + (paused ? 0 : dt);
		if (idleClock > 3) {
			idleClock = 0;
			idleLetter += 5;
		}
		const inHero = scene === HERO && !cut;
		if (inHero) idleLetter %= TWELVE;
		else idleLetter %= NAME;

		// Scrolling turns the letters back into their photos, ready to leave.
		const turned = clamp((c.local[HERO] - 0.2) / 0.7) * TWELVE;
		for (let i = 0; i < TWELVE; i++) {
			const open =
				!inHero || (clock >= OPENING_END && (i < turned || idles(i)));
			c.flips[i] = clamp(c.flips[i] + (open ? dt : -dt) / 0.2);
			if (inHero && open && c.flips[i] < 0.5) play(PHOTOS[i].color);
			const landed = clock >= OPENING.letters + OPENING.beat * i;
			setVisible(letters[i], landed && c.flips[i] <= 0.12);
		}
		if (clock < OPENING_END) c.flips.fill(0);

		const closing = cut?.kind === "move" && cut.at === PARTNERS ? cut.s : -1;
		const resting = scene === END && !cut;
		for (let i = 0; i < NAME; i++) {
			const open = resting && idles(i);
			c.endFlips[i] = clamp(c.endFlips[i] + (open ? dt : -dt) / 0.2);
			if (open && c.endFlips[i] < 0.5) play(PHOTOS[i].color);
			const landed =
				resting ||
				closing >= CLOSING.letters + CLOSING.beat * i ||
				(cut?.kind === "jump" && isOn(END));
			setVisible(endLetters[i], landed && c.endFlips[i] <= 0.12);
		}

		const lift =
			clock < OPENING_END ? 1 - outExpo((clock - OPENING.hold) / 0.7) : 0;
		root.style.setProperty("--lift", lift.toFixed(4));
		const gone =
			cut?.kind === "move" && cut.at === HERO
				? clamp((cut.s - 0.12) / 0.4) ** 2.2
				: 0;
		const center = c.h / 2 - (ambition.offsetTop + ambition.offsetHeight / 2);
		ambition.style.transform = gone
			? `translateY(${(center * gone).toFixed(1)}px) scale(${(1 - gone).toFixed(4)})`
			: "";
	}

	/* ------------------------------------------------------ words on screen */

	let ink = "";
	let playing = "";

	function setVisible(el: HTMLElement, visible: boolean) {
		const value = visible ? "visible" : "hidden";
		if (el.style.visibility !== value) el.style.visibility = value;
	}

	/** The interface takes its color from the photo in play. */
	function play(color: string) {
		if (color === playing) return;
		playing = color;
		root.style.setProperty("--play", color);
	}

	function flag(el: HTMLElement, name: string, on: boolean) {
		if (el.hasAttribute(name) !== on) el.toggleAttribute(name, on);
	}

	function dress(ground: Ground, tiles: Tile[]) {
		scenes.forEach((el, k) => flag(el, "data-on", isOn(k)));
		flag(
			title,
			"data-on",
			cut ? cut.kind === "move" && cut.at === HERO : scene === HERO,
		);
		// Logos wait until they are nearly needed.
		if (scene >= WHEEL) flag(scenes[PARTNERS], "data-near", true);

		const under =
			ground.iris && ground.iris.r > c.h * 0.5
				? ground.iris.color
				: ground.base;
		const next = css(under);
		if (next !== ink) {
			ink = next;
			root.style.setProperty("--paper", next);
			root.style.setProperty("--ink", under[0] > 0.5 ? "#000" : "#fff");
		}
		if (scene === WHEEL && !cut) {
			const top = Math.round(wheelTurn(c)) % POOL;
			if (PHOTOS[top]) play(PHOTOS[top].color);
		}

		const blank = tiles[BLANK];
		const size = blank.w / blankSide(c);
		const shown = blank.alpha > 0 && size > 0.05 && blank.y - blank.h < c.full;
		// Never `hidden`, so the keyboard can still reach the button and bring it up.
		flag(frameText, "data-on", shown);
		if (shown)
			frameText.style.transform = `translate(${blank.x}px, ${blank.y}px) translate(-50%, -50%) rotate(${blank.rot}rad) scale(${size})`;
	}

	/* -------------------------------------------------------------- the hand */

	let held: { x: number; y: number; id: number; moved: number } | null = null;
	let speed = 0;
	let point: { x: number; y: number } | null = null;

	/** Angle swept around the ring's center, or notches of the wheel. */
	function sweep(x: number, y: number, dx: number, dy: number) {
		if (scene === WHEEL) return -dx / (c.w > c.h ? c.w * 0.15 : c.w * 0.32);
		const rx = x - c.w / 2;
		const ry = y - c.h / 2;
		return (rx * dy - ry * dx) / Math.max(rx * rx + ry * ry, 3600);
	}

	function apply(amount: number) {
		if (scene === WHEEL) c.turn += amount;
		else c.spin += amount;
	}

	function onDown(e: PointerEvent) {
		skipOpening();
		if (cut || (scene !== RING && scene !== WHEEL) || e.button !== 0) return;
		held = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
		speed = 0;
	}

	function onMove(e: PointerEvent) {
		if (e.pointerType !== "touch") point = { x: e.clientX, y: e.clientY };
		if (!held || held.id !== e.pointerId) return;
		const dx = e.clientX - held.x;
		const dy = e.pointerType === "touch" ? 0 : e.clientY - held.y;
		held.moved += Math.hypot(dx, dy);
		const amount = sweep(e.clientX, e.clientY, dx, dy);
		apply(amount);
		speed = lerp(speed, amount * 60, 0.35);
		held.x = e.clientX;
		held.y = e.clientY;
		flag(root, "data-held", held.moved > 6);
	}

	function onUp() {
		held = null;
		flag(root, "data-held", false);
	}

	/** Scrolling picks a photo; the wheel rolls itself there and settles. */
	let reelSpeed = 0;
	let scrolled = window.scrollY;

	function turnWheel(dt: number) {
		const at = clamp(
			(window.scrollY - starts[WHEEL]) /
				((starts[PARTNERS] - starts[WHEEL]) * 0.86),
		);
		const along = lerp(FIRST, BLANK, at);
		const target = lerp(Math.round(along), along, 0.3);
		reelSpeed += ((target - c.reel) * 80 - reelSpeed * 17) * dt;
		c.reel += reelSpeed * dt;

		// Scrolling takes back what the hand turned, so it still ends on the frame.
		const moved = Math.abs(window.scrollY - scrolled) / c.h;
		scrolled = window.scrollY;
		const home = Math.round(c.turn / POOL) * POOL;
		c.turn = lerp(c.turn, home, clamp(moved * 4));
	}

	function coast(dt: number) {
		if (held) return;
		apply(speed * dt);
		speed *= Math.exp(-dt * 2.6);
		if (Math.abs(speed) < 0.001) speed = 0;
		if (scene === WHEEL && Math.abs(speed) < 1.4)
			c.turn = lerp(c.turn, Math.round(c.turn), 1 - Math.exp(-dt * 7));
	}

	function letterUnderHand() {
		if (!point || cut || clock < OPENING_END) return -1;
		const { x, y } = point;
		const boxes = scene === HERO ? c.slots : scene === END ? c.ends : [];
		return boxes.findIndex(
			(s) => Math.abs(s.x - x) < s.w / 2 + 2 && Math.abs(s.y - y) < s.h / 2,
		);
	}

	/* ------------------------------------------------------------- opening */

	const seen = root.hasAttribute("data-seen");

	function skipOpening() {
		if (clock < OPENING_END) clock = OPENING_END;
	}

	function runOpening(dt: number, now: number) {
		if (clock >= OPENING_END) return;
		if (window.scrollY > 4) return skipOpening();
		let ready = 0;
		for (let i = 0; i < TWELVE; i++) if (renderer?.ready(i)) ready++;
		if (!started && (ready >= 10 || now - born > 1400)) started = true;
		if (started || clock < OPENING.hold - 0.1) clock += dt;
	}

	/* --------------------------------------------------------------- loop */

	function tick(now: number) {
		frame = requestAnimationFrame(tick);
		const dt = Math.min((now - (last || now)) / 1000, 0.05);
		last = now;
		if (!paused) c.time += dt;

		runOpening(dt, now);
		followScroll(1 - Math.exp(-dt * 10));
		advance(dt, currentTiles, () => currentGround().base);
		coast(dt);
		turnWheel(dt);
		hover = letterUnderHand();
		playLetters(dt);

		const ground = currentGround();
		const tiles = currentTiles();
		dress(ground, tiles);
		draw(tiles, ground, dt);
		watchSpeed(dt);
	}

	function draw(tiles: Tile[], ground: Ground, dt: number) {
		if (!renderer) return;
		renderer.clear(ground.base);
		if (ground.iris && ground.iris.r > 0.5)
			renderer.disc(c.w / 2, c.h / 2, ground.iris.r, ground.iris.color);
		const order = tiles
			.map((_, i) => i)
			.sort((a, b) => tiles[a].z - tiles[b].z);
		const shutter = 0.5 / 60 / Math.max(dt, 1 / 240);
		const leap = Math.max(c.w, c.h) * 0.3;
		for (const i of order) {
			const t = tiles[i];
			const before = previous[i];
			let dx = 0;
			let dy = 0;
			if (before?.alpha) {
				dx = (t.x - before.x) * shutter;
				dy = (t.y - before.y) * shutter;
				if (Math.hypot(dx, dy) > leap) dx = dy = 0;
			}
			renderer.tile(t, dx, dy);
		}
		previous = tiles;
	}

	/** A phone that cannot keep up gets fewer pixels, not fewer frames. */
	function watchSpeed(dt: number) {
		slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
		if (slow > 45 && density > 1) {
			density = Math.max(1, density * 0.75);
			slow = 0;
			renderer?.resize(c.w, c.full, density);
		}
	}

	/* -------------------------------------------------------------- wiring */

	const life = new AbortController();
	const { signal } = life;
	window.addEventListener("pointerdown", onDown, { signal });
	window.addEventListener("pointermove", onMove, { signal, passive: true });
	window.addEventListener("pointerup", onUp, { signal });
	window.addEventListener("pointercancel", onUp, { signal });
	document.documentElement.addEventListener(
		"pointerleave",
		() => {
			point = null;
		},
		{ signal },
	);
	window.addEventListener("keydown", (e) => e.key !== "Tab" && skipOpening(), {
		signal,
	});
	pauseButton.addEventListener(
		"click",
		() => {
			paused = !paused;
			pauseButton.textContent = paused ? "Play motion" : "Pause motion";
		},
		{ signal },
	);
	root.addEventListener(
		"focusin",
		(e) => {
			const target = e.target as HTMLElement;
			if (!target.matches(":focus-visible")) return;
			const inFrame = frameText.contains(target);
			const k = inFrame ? WHEEL : scenes.findIndex((el) => el.contains(target));
			if (k < 0 || (!inFrame && sceneAt(window.scrollY) === k)) return;
			window.scrollTo({ top: inFrame ? starts[PARTNERS] - 20 : starts[k] + 2 });
		},
		{ signal },
	);

	density = Math.min(window.devicePixelRatio || 1, 2);
	const born = performance.now();
	layout();
	const observer = new ResizeObserver(layout);
	observer.observe(root);
	observer.observe(scenes[HERO]);
	document.fonts.ready.then(() => !signal.aborted && layout());

	followScroll(1);
	scene = sceneAt(window.scrollY);
	if (scene > HERO) clock = OPENING_END;
	else if (seen) clock = OPENING.letters - 0.3;
	try {
		localStorage.setItem(SEEN, "1");
	} catch {
		// Private browsing: the opening simply plays again.
	}
	play(PHOTOS[0].color);

	const photos = [...PHOTOS.keys()];
	Promise.all(photos.slice(0, TWELVE).map(renderer.load)).then(() =>
		photos.slice(TWELVE).map(renderer.load),
	);

	root.removeAttribute("data-waiting");
	frame = requestAnimationFrame(tick);

	return () => {
		life.abort();
		observer.disconnect();
		cancelAnimationFrame(frame);
		renderer.destroy();
		canvas.remove();
		for (const el of [...letters, ...endLetters, ambition, track, frameText])
			el.removeAttribute("style");
		root.removeAttribute("style");
	};
}
