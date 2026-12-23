import generated from "./photos.generated.json";

export type Rgb = [number, number, number];

export type Photo = {
	id: string;
	alt: string;
	/** Width over height. */
	ratio: number;
	/** The point a crop keeps in view. */
	focus: [number, number];
	color: string;
	rgb: Rgb;
};

const rgb = (hex: string): Rgb => [
	Number.parseInt(hex.slice(1, 3), 16) / 255,
	Number.parseInt(hex.slice(3, 5), 16) / 255,
	Number.parseInt(hex.slice(5, 7), 16) / 255,
];

/** To add a photo, add it to photos.json and run `node scripts/film-photos.mjs`. */
export const PHOTOS: Photo[] = generated.map((photo) => ({
	...photo,
	focus: photo.focus as [number, number],
	rgb: rgb(photo.color),
}));

export const photoUrl = (photo: Photo) => `/assets/film/${photo.id}.webp`;
