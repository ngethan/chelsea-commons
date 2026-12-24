import { cubicBezier } from "motion/react";
import { Fragment, useEffect, useRef } from "react";

const open = cubicBezier(0.3, 0, 0.05, 1);
// Seconds: how long a word takes, and how far behind its neighbor it starts.
const EACH = 0.95;
const BEHIND = 0.05;
const SLIVER = 0.16;

/**
 * Text whose words start pressed into slivers at the left of their line and
 * open in reading order, each one pushing the rest along until the line is full.
 */
export function SqueezeText({
	parts,
	className,
}: {
	parts: { text: string; className?: string }[];
	className?: string;
}) {
	const line = useRef<HTMLParagraphElement>(null);
	useEffect(() => {
		const root = line.current;
		if (
			!root ||
			matchMedia("(prefers-reduced-motion: reduce)").matches ||
			// Already being read.
			root.getBoundingClientRect().top < innerHeight * 0.9
		)
			return;
		const words = Array.from(root.querySelectorAll<HTMLElement>("span > span"));
		let frame = 0;
		let start = 0;
		function draw(now: number) {
			start ||= now;
			const time = (now - start) / 1000;
			frame = 0;
			if (place(time)) frame = requestAnimationFrame(draw);
		}
		/** Puts every word where it is at this time. False once they are all home. */
		function place(time: number) {
			let moving = false;
			let top = Number.NaN;
			let n = 0;
			let x = 0;
			const spots = words.map((word) => ({
				word,
				left: word.offsetLeft,
				top: word.offsetTop,
				width: word.offsetWidth,
			}));
			for (const [i, { word, left, top: y, width }] of spots.entries()) {
				if (y !== top) {
					top = y;
					n = 0;
					x = left;
				}
				const along = Math.max(0, Math.min(1, (time - n * BEHIND) / EACH));
				const share = SLIVER + (1 - SLIVER) * open(along);
				const done = along === 1;
				if (!done) moving = true;
				// Whoever came before has finished too, so this is its own place.
				if (done) x = left;
				word.style.translate = done ? "" : `${x - left}px`;
				word.style.clipPath = done
					? ""
					: `inset(-20% ${width * (1 - share)}px -20% 0)`;
				const next = spots[i + 1];
				const space = next?.top === y ? next.left - left - width : 0;
				x += (width + space) * share;
				n++;
			}
			return moving;
		}
		place(0);
		const sizing = new ResizeObserver(() => {
			if (!start) place(0);
		});
		sizing.observe(root);
		const watching = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				watching.disconnect();
				frame = requestAnimationFrame(draw);
			},
			{ rootMargin: "0px 0px -22% 0px" },
		);
		watching.observe(root);
		return () => {
			cancelAnimationFrame(frame);
			sizing.disconnect();
			watching.disconnect();
			place(Number.POSITIVE_INFINITY);
		};
	}, []);
	return (
		<p ref={line} className={className}>
			{parts.map((part) => (
				<span key={part.text} className={part.className}>
					{part.text.split(" ").map((word, i) => (
						<Fragment key={i}>
							<span className="inline-block">{word}</span>{" "}
						</Fragment>
					))}
				</span>
			))}
		</p>
	);
}
