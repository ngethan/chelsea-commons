import type { Lane, Spot } from "./flight";

type Photo = {
	id: number;
	label: string;
	// Width over height.
	ratio: number;
	wide: readonly [Lane, Spot];
	tall: readonly [Lane, Spot];
};

// To add a photo, drop a WebP in public/orbit and add an entry. Order is the
// order they fly past. Each has a lane to fly along and a spot to end up in, one
// pair for wide screens and one for phones, where everything passes above or
// below the words. A lane and its spot must be on the same side of the words;
// flight.test.ts checks that no photo ever touches them.
export const photos: Photo[] = [
	{
		id: 32,
		label: "Builders Cup",
		ratio: 1.5,
		wide: [
			["right", 0.54, -0.65, 0.15],
			[0.82, -0.51, 0.18],
		],
		tall: [
			["top", 0.62, -0.66, 0.18],
			[-0.64, -0.7, 0.21],
		],
	},
	{
		id: 15,
		label: "Friends on the rooftop",
		ratio: 0.99,
		wide: [
			["left", 0.53, 0.36, 0.11],
			[-0.62, -0.03, 0.13],
		],
		tall: [
			["bottom", 0.5, -0.74, 0.14],
			[-0.72, 0.41, 0.16],
		],
	},
	{
		id: 13,
		label: "Sidewalk dinner",
		ratio: 1.33,
		wide: [
			["top", 0.04, -0.13, 0.14],
			[-0.28, -0.54, 0.17],
		],
		tall: [
			["top", 0.03, -0.74, 0.16],
			[-0.04, -0.7, 0.18],
		],
	},
	{
		id: 1,
		label: "Poker night",
		ratio: 0.75,
		wide: [
			["bottom", 0.37, -0.03, 0.1],
			[-0.1, 0.74, 0.1],
		],
		tall: [
			["bottom", 0.62, -0.24, 0.14],
			[-0.78, 0.78, 0.12],
		],
	},
	{
		id: 34,
		label: "By the Statue of Liberty",
		ratio: 1.5,
		wide: [
			["left", 0.58, -0.54, 0.15],
			[-0.78, -0.52, 0.18],
		],
		tall: [
			["top", 0.38, -0.16, 0.19],
			[0.53, -0.56, 0.2],
		],
	},
	{
		id: 9,
		label: "Dinner with Cory Levy",
		ratio: 1.33,
		wide: [
			["right", 0.42, -0.07, 0.12],
			[0.5, -0.08, 0.1],
		],
		tall: [
			["bottom", 0.03, 0.74, 0.15],
			[0.7, 0.37, 0.16],
		],
	},
	{
		id: 33,
		label: "Rooftop social",
		ratio: 1.49,
		wide: [
			["bottom", 0.08, -0.32, 0.14],
			[-0.32, 0.75, 0.17],
		],
		tall: [
			["bottom", 0.52, -0.5, 0.18],
			[0.27, 0.57, 0.2],
		],
	},
	{
		id: 5,
		label: "Friends at dinner",
		ratio: 0.98,
		wide: [
			["top", 0.18, -0.44, 0.1],
			[-0.54, -0.62, 0.1],
		],
		tall: [
			["top", 0.36, 0.25, 0.13],
			[0.77, -0.7, 0.12],
		],
	},
	{
		id: 14,
		label: "Making pasta",
		ratio: 1.79,
		wide: [
			["right", 0.17, 0.11, 0.15],
			[0.62, 0.22, 0.18],
		],
		tall: [
			["bottom", 0.03, -0.74, 0.19],
			[-0.33, 0.6, 0.18],
		],
	},
	{
		id: 19,
		label: "Builders Cup team",
		ratio: 0.96,
		wide: [
			["left", 0.58, -0.32, 0.11],
			[-0.87, -0.18, 0.1],
		],
		tall: [
			["top", 0.03, 0.15, 0.14],
			[-0.14, -0.38, 0.13],
		],
	},
	{
		id: 27,
		label: "Pizza and board games at Harvey",
		ratio: 1.5,
		wide: [
			["bottom", 0.51, 0.37, 0.14],
			[0.32, 0.67, 0.18],
		],
		tall: [
			["top", 0.19, 0.74, 0.18],
			[-0.56, -0.56, 0.21],
		],
	},
	{
		id: 7,
		label: "Talking across the table",
		ratio: 0.98,
		wide: [
			["left", 0.04, 0.05, 0.12],
			[-0.46, 0.38, 0.13],
		],
		tall: [
			["bottom", 0.03, 0.49, 0.14],
			[-0.22, 0.39, 0.13],
		],
	},
	{
		id: 16,
		label: "Rooftop mixer",
		ratio: 0.98,
		wide: [
			["top", 0.45, 0.29, 0.11],
			[-0.06, -0.65, 0.1],
		],
		tall: [
			["top", 0.03, 0.74, 0.14],
			[0.27, -0.38, 0.12],
		],
	},
	{
		id: 28,
		label: "Stripe dinner",
		ratio: 1.5,
		wide: [
			["right", 0.27, 0.57, 0.14],
			[0.59, 0.51, 0.15],
		],
		tall: [
			["bottom", 0.62, 0.53, 0.19],
			[0.65, 0.83, 0.21],
		],
	},
	{
		id: 2,
		label: "Dinner by candlelight",
		ratio: 0.97,
		wide: [
			["left", 0.44, 0.74, 0.12],
			[-0.79, 0.46, 0.15],
		],
		tall: [
			["top", 0.55, 0.74, 0.14],
			[0.74, -0.39, 0.14],
		],
	},
	{
		id: 26,
		label: "Dinner with M13",
		ratio: 0.99,
		wide: [
			["bottom", 0.15, 0.11, 0.11],
			[0.08, 0.7, 0.1],
		],
		tall: [
			["bottom", 0.47, 0.54, 0.14],
			[0.77, 0.6, 0.12],
		],
	},
	{
		id: 11,
		label: "Dinner by the wine shelves",
		ratio: 1.33,
		wide: [
			["top", 0.03, 0.06, 0.14],
			[0.21, -0.52, 0.16],
		],
		tall: [
			["top", 0.11, -0.51, 0.16],
			[-0.69, -0.38, 0.17],
		],
	},
	{
		id: 29,
		label: "Dinner with Lerer Hippeau",
		ratio: 1,
		wide: [
			["right", 0.54, 0.4, 0.1],
			[0.88, 0.47, 0.1],
		],
		tall: [
			["bottom", 0.62, 0.25, 0.13],
			[0.16, 0.85, 0.12],
		],
	},
	{
		id: 10,
		label: "Boat party",
		ratio: 1.5,
		wide: [
			["top", 0.3, 0.38, 0.14],
			[0.5, -0.62, 0.18],
		],
		tall: [
			["bottom", 0.19, 0.05, 0.18],
			[-0.33, 0.83, 0.2],
		],
	},
];
