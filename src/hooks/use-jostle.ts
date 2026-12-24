import { type RefObject, useEffect } from "react";
import { type Bench, type Push, squeeze } from "../lib/bench";

type Row = {
	items: HTMLElement[];
	home: number[];
	own: number[];
	bench: Bench;
};

// Gaps want more than they get, so the row is always pressing back into place.
const PRESSED = 1.5;
// The walls need something to press on, or the end items never come to rest.
const CUSHION = 1;

/**
 * Seats a container's items like people on a bench: the one under the pointer
 * gets some room, its neighbors give it up, and a quick move carries them along.
 * Items stay laid out by CSS. This only shifts them, one bench per visual row.
 */
export function useJostle(
	container: RefObject<HTMLElement | null>,
	{
		items: selector,
		room,
		arrive = false,
	}: {
		items: string;
		/** Extra space for the one under the pointer. */
		room: number;
		/** Start packed together in the middle, and spread out on first sight. */
		arrive?: boolean;
	},
) {
	useEffect(() => {
		const root = container.current;
		if (!root || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let rows: Row[] = [];
		let frame = 0;
		let last = 0;
		let over: { row: Row; push: Push; item: number; moved: number } | null =
			null;
		let waiting = arrive && root.getBoundingClientRect().top > innerHeight;

		function measure() {
			if (!root) return;
			const seats = new Map<number, HTMLElement[]>();
			for (const item of root.querySelectorAll<HTMLElement>(selector)) {
				const line = Math.round(item.offsetTop + item.offsetHeight / 2);
				const near = [...seats.keys()].find((y) => Math.abs(y - line) < 12);
				const seat = seats.get(near ?? line) ?? [];
				seat.push(item);
				seats.set(near ?? line, seat);
			}
			over = null;
			rows = [...seats.values()].map((items) => {
				const own = items.map((item) => item.offsetWidth);
				const home = items.map((item, i) => item.offsetLeft + own[i] / 2);
				const left = home[0] - own[0] / 2 - CUSHION;
				const right = home[home.length - 1] + own[own.length - 1] / 2 + CUSHION;
				const wants = [PRESSED * CUSHION];
				for (let i = 1; i < items.length; i++)
					wants.push(
						PRESSED *
							Math.max(0, home[i] - home[i - 1] - (own[i] + own[i - 1]) / 2),
					);
				wants.push(PRESSED * CUSHION);
				const at = [...home];
				if (waiting) {
					let x = (left + right - own.reduce((sum, w) => sum + w, 0)) / 2;
					for (const [i, w] of own.entries()) {
						at[i] = x + w / 2;
						x += w;
					}
				}
				const speed = items.map(() => 0);
				return {
					items,
					home,
					own,
					bench: { left, right, wants, thick: [...own], at, speed },
				};
			});
			place();
		}
		function place() {
			for (const { items, home, bench } of rows)
				for (const [i, item] of items.entries()) {
					const shift = bench.at[i] - home[i];
					item.style.translate =
						Math.abs(shift) < 0.05 ? "" : `${shift.toFixed(2)}px 0`;
				}
		}
		function tick(now: number) {
			frame = 0;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
			last = now;
			let moving = !!over;
			if (over && now - over.moved > 60) over.push.speed *= Math.exp(-12 * dt);
			for (const row of rows) {
				const { bench, own } = row;
				for (let i = 0; i < own.length; i++) {
					const goal =
						own[i] + (over?.row === row && over.item === i ? room : 0);
					bench.thick[i] += (goal - bench.thick[i]) * (1 - Math.exp(-9 * dt));
					if (Math.abs(goal - bench.thick[i]) > 0.1) moving = true;
				}
				squeeze(bench, dt, bench, over?.row === row ? over.push : undefined);
				if (bench.speed.some((speed) => Math.abs(speed) > 2)) moving = true;
			}
			place();
			if (moving) wake();
			else last = 0;
		}
		function wake() {
			if (!frame && !waiting) frame = requestAnimationFrame(tick);
		}
		function move(e: PointerEvent) {
			if (
				e.pointerType !== "mouse" ||
				waiting ||
				!(e.target instanceof Element)
			)
				return;
			const target = e.target.closest<HTMLElement>(selector);
			const row = target
				? rows.find((r) => r.items.includes(target))
				: over?.row;
			if (!row) return;
			const box = row.items[0].offsetParent?.getBoundingClientRect();
			const x = e.clientX - (box?.left ?? 0);
			const item = target ? row.items.indexOf(target) : -1;
			let speed = 0;
			if (over?.row === row) {
				const seconds = Math.max((e.timeStamp - over.moved) / 1000, 0.004);
				speed = over.push.speed;
				speed += ((x - over.push.x) / seconds - speed) * 0.35;
			}
			over = { row, item, push: { x, speed, reach: 120 }, moved: e.timeStamp };
			wake();
		}
		function leave() {
			over = null;
			wake();
		}

		measure();
		const sizing = new ResizeObserver(measure);
		sizing.observe(root);
		// A picture without a known size changes the row when it lands.
		root.addEventListener("load", measure, true);
		root.addEventListener("pointermove", move);
		root.addEventListener("pointerleave", leave);
		const watching = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				watching.disconnect();
				waiting = false;
				wake();
			},
			{ rootMargin: "0px 0px -12% 0px" },
		);
		watching.observe(root);
		return () => {
			cancelAnimationFrame(frame);
			sizing.disconnect();
			watching.disconnect();
			root.removeEventListener("load", measure, true);
			root.removeEventListener("pointermove", move);
			root.removeEventListener("pointerleave", leave);
			for (const { items } of rows)
				for (const item of items) item.style.translate = "";
		};
	}, [container, selector, room, arrive]);
}
