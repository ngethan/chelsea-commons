import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// In order around the wall, starting with the opening frame.
const photos = [
	15, 14, 1, 34, 16, 11, 19, 13, 5, 27, 2, 32, 29, 10, 26, 33, 9, 7, 28,
];

export function PhotoWall() {
	const wall = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const [ready, setReady] = useState(false);
	const player =
		useRef<ReturnType<typeof import("./wall-renderer").mountWall>>(null);

	useEffect(() => {
		const root = wall.current;
		if (!root) return;
		let disposed = false;
		import("./wall-renderer")
			.then(({ mountWall }) => {
				if (!disposed) player.current = mountWall(root, photos, setReady);
			})
			.catch(() => setReady(false));
		return () => {
			disposed = true;
			player.current?.dispose();
		};
	}, []);

	return (
		<section className="relative h-[var(--stable-vh,100svh)] min-h-[580px] overflow-clip">
			<h1 className="absolute inset-x-0 top-[29%] -translate-y-1/2 text-center font-medium text-[min(14vw,8svh)] min-[700px]:text-[min(8vw,11svh)] tracking-[-.05em] leading-[.92]">
				Ambition
				<br />
				loves company
			</h1>
			<div
				ref={wall}
				aria-hidden="true"
				className={`absolute inset-x-0 top-[63%] h-[52%] -translate-y-1/2 select-none touch-pan-y touch-pinch-zoom motion-safe:cursor-grab motion-safe:active:cursor-grabbing ${ready ? "" : "pointer-events-none"}`}
			>
				{!ready && (
					<div className="absolute inset-0 grid grid-cols-[repeat(5,24vw)] min-[700px]:grid-cols-[repeat(9,11vw)] place-content-center gap-[.8vw] motion-safe:animate-in motion-safe:fade-in motion-safe:[animation-delay:1s] motion-safe:[animation-fill-mode:both] duration-300">
						{photos.slice(0, 10).map((id, i) => (
							<img
								key={id}
								src={`/orbit/${id}.webp`}
								alt=""
								className="w-full h-[min(24vw,12svh)] object-cover min-[700px]:h-[min(11vw,17svh)] min-[700px]:last:hidden min-[700px]:[transform:var(--curve)]"
								style={
									{
										"--curve": `perspective(38vw) rotateY(${(4 - i) * 9}deg) scaleY(${1 + 0.063 * (4 - i) ** 2})`,
									} as React.CSSProperties
								}
							/>
						))}
					</div>
				)}
				<canvas className="absolute inset-0 size-full" />
			</div>
			<p className="absolute bottom-[7%] inset-x-0 flex items-center justify-center gap-3 text-sm md:text-base tracking-tight">
				New York, NY <span className="size-1 rounded-full bg-current" /> San
				Francisco, CA
			</p>
			{ready && (
				<button
					type="button"
					className="absolute right-4 bottom-4 p-3 rounded-full bg-white motion-reduce:hidden opacity-0 pointer-events-none focus-visible:opacity-100 focus-visible:pointer-events-auto"
					aria-label={paused ? "Play photo wall" : "Pause photo wall"}
					onClick={() => {
						player.current?.pause(!paused);
						setPaused(!paused);
					}}
				>
					{paused ? <Play /> : <Pause />}
				</button>
			)}
		</section>
	);
}
