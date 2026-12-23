import { ScrollVelocityRow } from "./ui/scroll-based-velocity";

// WebP id in public/orbit, description, width / height
const PHOTOS = [
	[15, "Friends on the rooftop", 1],
	[34, "By the Statue of Liberty", 3 / 2],
	[5, "Friends at dinner", 1],
	[14, "Making pasta", 16 / 9],
	[16, "Rooftop mixer", 1],
	[10, "Boat party", 3 / 2],
	[26, "Dinner with M13", 1],
	[32, "Builders Cup", 3 / 2],
	[1, "Poker night", 3 / 4],
	[13, "Sidewalk dinner", 4 / 3],
] as const;

const TILTS = ["-rotate-2", "rotate-1", "rotate-2", "-rotate-1"];

export function PhotoStrip() {
	return (
		<ScrollVelocityRow baseVelocity={1} direction={-1} lockDirection>
			{PHOTOS.map(([id, label, ratio], i) => (
				<img
					key={id}
					src={`/orbit/${id}.webp`}
					alt={label}
					decoding="async"
					style={{ aspectRatio: ratio }}
					className={`my-6 mx-2 md:mx-3 h-[clamp(150px,18vw,290px)] rounded-[5px] object-cover ${TILTS[i % TILTS.length]}`}
				/>
			))}
		</ScrollVelocityRow>
	);
}
