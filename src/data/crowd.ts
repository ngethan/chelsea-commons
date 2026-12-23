export type CrowdPhoto = {
	/** Names the exported files in public/assets/crowd. */
	name: string;
	/** The original, from the repo root. */
	from: string;
	/** Width over height. The export script says so when it is wrong. */
	aspect: number;
	/** Many faces, so it needs room. Everyone else is a smaller print. */
	large?: true;
	/** What to keep in frame when the tile is narrow: 0,0 is top left, 1,1 bottom right. */
	focus: [x: number, y: number];
};

const EVENTS = "public/assets/events";
const LETTER = "public/assets/letter";

/**
 * The photos in the landing page hero, in the order they arrive. The first one
 * comes in alone. To add one, add a line and run
 * `node scripts/export-crowd.mjs`.
 */
// biome-ignore format: one photo per line
export const CROWD: CrowdPhoto[] = [
	{ name: "poker", from: `${EVENTS}/31s59mlz-pizza-poker-board-games-with-pareto/IMG_7949.JPG`, aspect: 0.75, focus: [0.42, 0.48] },
	{ name: "cooking", from: `${EVENTS}/jxxvlz64-firstmark-rho-pasta-making/01.webp`, aspect: 1.78, focus: [0.68, 0.32], large: true },
	{ name: "lift", from: `${EVENTS}/mu0akf9q-nyc-healthcare-builders-rooftop-mixer/IMG_8176.webp`, aspect: 0.99, focus: [0.55, 0.42] },
	{ name: "skyline", from: `${LETTER}/rooftop-social.webp`, aspect: 1.49, focus: [0.5, 0.45] },
	{ name: "sidewalk", from: `${EVENTS}/ir6ssuak-soxton-ai-dinner/IMG_6778.JPG`, aspect: 1.33, focus: [0.5, 0.52], large: true },
	{ name: "arm-in-arm", from: `${EVENTS}/7z6dr7uw-tq-ventures-dinner/4D61EA98-9764-4ADB-BDA3-4A1B47F69C30_1_201_a.png`, aspect: 0.98, focus: [0.5, 0.64] },
	{ name: "statue", from: `${LETTER}/yacht-party.webp`, aspect: 1.5, focus: [0.5, 0.45], large: true },
	{ name: "round-table", from: `${EVENTS}/8i0goieb-chelsea-commons-x-cory-levy-private-dinner/1783434832333.jpeg`, aspect: 1.33, focus: [0.5, 0.4] },
	{ name: "across-the-table", from: `${EVENTS}/7z6dr7uw-tq-ventures-dinner/B41C345C-79E7-4684-82E9-4ACA06AB73FD_1_201_a.png`, aspect: 0.98, focus: [0.72, 0.6] },
	{ name: "harvey", from: `${EVENTS}/pg0du82x-harvey-pizza-board-games/01.webp`, aspect: 1.5, focus: [0.45, 0.52], large: true },
	{ name: "long-table", from: `${EVENTS}/dsysfoju-chelsea-commons-dinner-hosted-by-chelsea-commons-x-menlo-ventures-x-rho/IMG_0082.JPG`, aspect: 1.33, focus: [0.5, 0.5], large: true },
	{ name: "jerseys", from: `${EVENTS}/nrletiv9-builders-cup-2026-a-hackathon-by-ramp/IMG_8196.png`, aspect: 0.96, focus: [0.5, 0.55] },
	{ name: "stripe", from: `${EVENTS}/pm7ju8nh-stripe-dinner/01.webp`, aspect: 1.5, focus: [0.3, 0.4], large: true },
	{ name: "blue-bottles", from: `${EVENTS}/p1tqv9u2-m13-x-chelsea-commons-young-builders-dinner/1782330280728.jpeg`, aspect: 0.99, focus: [0.5, 0.62] },
	{ name: "build", from: `${LETTER}/ramp-hackathon.webp`, aspect: 1.5, focus: [0.55, 0.45], large: true },
	{ name: "sushi", from: `${EVENTS}/tdxwxj1w-lerer-hippeau-dinner/1783434831654.jpeg`, aspect: 1.0, focus: [0.5, 0.45] },
	{ name: "dusk", from: `${EVENTS}/mu0akf9q-nyc-healthcare-builders-rooftop-mixer/IMG_8177.webp`, aspect: 0.98, focus: [0.5, 0.6] },
	{ name: "candlelight", from: `${EVENTS}/7z6dr7uw-tq-ventures-dinner/13CC9011-23CC-46C0-8319-DAD1F23C4BD9_1_201_a.png`, aspect: 0.97, focus: [0.4, 0.68] },
];

/** Everyone in one frame. Always in the crowd, and what scrolling opens up. */
// biome-ignore format: one photo per line
export const FINALE: CrowdPhoto = { name: "boat", from: `${EVENTS}/9fiw8f43-boat-party/01.webp`, aspect: 1.5, focus: [0.5, 0.45], large: true };

/** Exported widths. The hero picks one per screen; only the finale has the largest. */
export const WIDTHS = [560, 1120] as const;
export const FINALE_WIDTH = 2000;

export const crowdSrc = (photo: CrowdPhoto, width: number) =>
	`/assets/crowd/${photo.name}-${width}.webp`;
