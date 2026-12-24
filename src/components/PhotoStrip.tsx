import { ScrollVelocityRow } from "./ui/scroll-based-velocity";

// WebP id in public/orbit, width / height and description. Oldest event first.
const PHOTOS = [
	[1, 3 / 4, "Poker night with Pareto"],
	[26, 1, "Dinner with M13"],
	[5, 1, "Friends at dinner"],
	[16, 1, "Rooftop mixer"],
	[15, 1, "Friends on the rooftop"],
	[13, 4 / 3, "Sidewalk dinner with Soxton"],
	[32, 3 / 2, "The team at the Builders Cup hackathon"],
	[14, 16 / 9, "Making pasta"],
	[34, 3 / 2, "By the Statue of Liberty"],
	[10, 3 / 2, "Boat party"],
] as const;

export function PhotoStrip() {
	return (
		<ScrollVelocityRow baseVelocity={1} direction={-1} lockDirection>
			{PHOTOS.map(([id, ratio, label]) => (
				<img
					key={id}
					src={`/orbit/${id}.webp`}
					alt={label}
					decoding="async"
					style={{ aspectRatio: ratio }}
					className="mx-2 my-6 h-[clamp(150px,18vw,290px)] rounded-[5px] object-cover md:mx-3"
				/>
			))}
		</ScrollVelocityRow>
	);
}
