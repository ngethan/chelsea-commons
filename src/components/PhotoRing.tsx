import type { CSSProperties, PointerEvent } from "react";

// WebP, then each print's center (from the ring center) and side, in %.
const photos = [
	//        landscape         portrait
	[13, [-4, -34, 19], [-16, -35, 27]],
	[32, [14, -29, 23], [17, -31, 31]],
	[14, [28, -20, 16], [35, -22, 22]],
	[27, [35, -3, 10], [32, -13, 13]],
	[10, [30, 11, 19], [31, 18, 24]],
	[7, [21, 27, 23], [25, 29, 31]],
	[15, [3, 32, 16], [3, 38, 20]],
	[16, [-15, 32, 10], [-32, 38, 15]],
	[19, [-28, 21, 19], [-16, 30, 23]],
	[28, [-33, 4, 23], [-29, 20, 30]],
	[34, [-33, -13, 16], [-32, -17, 24]],
	[11, [-19, -24, 10], [-36, -29, 14]],
] as const;

function parallax(event: PointerEvent<HTMLElement>) {
	if (event.pointerType !== "mouse") return;
	const root = event.currentTarget;
	const rect = root.getBoundingClientRect();
	root.style.setProperty(
		"--dx",
		`${(event.clientX / rect.width - 0.5) * 24}px`,
	);
	root.style.setProperty(
		"--dy",
		`${((event.clientY - rect.top) / rect.height - 0.5) * 24}px`,
	);
}

export function PhotoRing() {
	return (
		<section
			className="photo-ring-hero"
			onPointerMove={parallax}
			onPointerLeave={({ currentTarget }) => {
				currentTarget.style.removeProperty("--dx");
				currentTarget.style.removeProperty("--dy");
			}}
		>
			<div className="photo-ring-group">
				<div className="photo-ring-field" aria-hidden="true">
					{photos.map(([id, [x, y, size], [px, py, side]], index) => (
						<img
							key={id}
							alt=""
							draggable={false}
							src={`/orbit/${id}.webp`}
							style={
								{
									"--x": `${x}cqw`,
									"--y": `${y}cqh`,
									"--size": size,
									"--px": `${px}cqw`,
									"--py": `${py}cqh`,
									"--side": side,
									"--depth": (size - 15) / 10,
									"--delay": `${index * 28}ms`,
								} as CSSProperties
							}
						/>
					))}
				</div>
				<div className="photo-ring-copy">
					<h1 className="font-medium tracking-[-.045em] leading-[.98]">
						Ambition loves company
					</h1>
					<p className="mt-3 md:mt-4 flex justify-center gap-5 text-sm md:text-base tracking-tight whitespace-nowrap">
						<span>New York, NY</span> <span>San Francisco, CA</span>
					</p>
				</div>
			</div>
		</section>
	);
}
