import { shortDate } from "../lib/lumaEvents";
import { photos } from "./heroPhotos";
import { ScrollVelocityRow } from "./ui/scroll-based-velocity";

// WebP id in public/orbit, and width / height. Oldest event first.
const PHOTOS = [
	[1, 3 / 4],
	[26, 1],
	[5, 1],
	[16, 1],
	[15, 1],
	[13, 4 / 3],
	[32, 3 / 2],
	[14, 16 / 9],
	[34, 3 / 2],
	[10, 3 / 2],
] as const;

export function PhotoStrip() {
	return (
		<ScrollVelocityRow baseVelocity={1} direction={-1} lockDirection>
			{PHOTOS.map(([id, ratio]) => {
				const [, label, , , day] =
					photos.find((photo) => photo[0] === id) ?? photos[0];
				return (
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
				);
			})}
		</ScrollVelocityRow>
	);
}
