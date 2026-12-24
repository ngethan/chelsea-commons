import { shortDate } from "../lib/lumaEvents";
import { ScrollVelocityRow } from "./ui/scroll-based-velocity";

// WebP id in public/orbit, width / height, description and day. Oldest first.
const PHOTOS = [
	[1, 3 / 4, "Poker night with Pareto", "2026-06-16"],
	[26, 1, "Dinner with M13", "2026-06-23"],
	[5, 1, "Friends at dinner", "2026-07-08"],
	[16, 1, "Rooftop mixer", "2026-07-14"],
	[15, 1, "Friends on the rooftop", "2026-07-14"],
	[13, 4 / 3, "Sidewalk dinner with Soxton", "2026-07-15"],
	[32, 3 / 2, "The team at the Builders Cup hackathon", "2026-07-18"],
	[14, 16 / 9, "Making pasta", "2026-08-03"],
	[34, 3 / 2, "By the Statue of Liberty", "2026-08-07"],
	[10, 3 / 2, "Boat party", "2026-08-07"],
] as const;

export function PhotoStrip() {
	return (
		<ScrollVelocityRow baseVelocity={1} direction={-1} lockDirection>
			{PHOTOS.map(([id, ratio, label, day]) => (
				<figure key={id} className="relative mx-2 mt-6 mb-10 md:mx-3">
					<img
						src={`/orbit/${id}.webp`}
						alt={label}
						decoding="async"
						style={{ aspectRatio: ratio }}
						className="h-[clamp(150px,18vw,290px)] rounded-[5px] object-cover"
					/>
					<figcaption className="photo-day top-full left-0">
						<time dateTime={day}>{shortDate(day)}</time>
					</figcaption>
				</figure>
			))}
		</ScrollVelocityRow>
	);
}
