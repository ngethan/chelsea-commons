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
			["right", 0.12, -0.34, 0.15],
			[0.778, -0.333, 0.176],
		],
		tall: [
			["top", 0.08, 0.3, 0.23],
			[-0.605, -0.711, 0.223],
		],
	},
	{
		id: 15,
		label: "Friends on the rooftop",
		ratio: 0.99,
		wide: [
			["left", 0.3, 0.42, 0.11],
			[-0.535, -0.067, 0.132],
		],
		tall: [
			["bottom", 0.2, -0.42, 0.18],
			[-0.656, 0.374, 0.171],
		],
	},
	{
		id: 13,
		label: "Sidewalk dinner",
		ratio: 1.333,
		wide: [
			["top", 0.1, -0.3, 0.14],
			[-0.264, -0.522, 0.167],
		],
		tall: [
			["top", 0.42, -0.5, 0.2],
			[0.154, -0.735, 0.195],
		],
	},
	{
		id: 1,
		label: "Poker night",
		ratio: 0.75,
		wide: [
			["bottom", 0.22, 0.36, 0.1],
			[-0.299, 0.589, 0.097],
		],
		tall: [
			["bottom", 0.06, 0.4, 0.17],
			[-0.154, 0.379, 0.122],
		],
	},
	{
		id: 34,
		label: "By the Statue of Liberty",
		ratio: 1.498,
		wide: [
			["left", 0.1, -0.3, 0.15],
			[-0.778, -0.4, 0.176],
		],
		tall: [
			["top", 0.16, -0.2, 0.24],
			[0.656, -0.564, 0.209],
		],
	},
	{
		id: 9,
		label: "Dinner with Cory Levy",
		ratio: 1.333,
		wide: [
			["right", 0.42, 0.5, 0.12],
			[0.514, -0.133, 0.105],
		],
		tall: [
			["bottom", 0.46, 0.1, 0.19],
			[0.318, 0.339, 0.167],
		],
	},
	{
		id: 33,
		label: "Rooftop social",
		ratio: 1.489,
		wide: [
			["bottom", 0.06, -0.24, 0.14],
			[-0.042, 0.522, 0.167],
		],
		tall: [
			["bottom", 0.1, -0.24, 0.23],
			[0.656, 0.517, 0.206],
		],
	},
	{
		id: 5,
		label: "Friends at dinner",
		ratio: 0.977,
		wide: [
			["top", 0.34, 0.3, 0.1],
			[-0.458, -0.644, 0.097],
		],
		tall: [
			["top", 0.5, 0.42, 0.16],
			[0.718, -0.77, 0.125],
		],
	},
	{
		id: 14,
		label: "Making pasta",
		ratio: 1.786,
		wide: [
			["right", 0.2, 0.16, 0.15],
			[0.694, 0.156, 0.184],
		],
		tall: [
			["bottom", 0.3, 0.46, 0.24],
			[-0.641, 0.581, 0.195],
		],
	},
	{
		id: 19,
		label: "Builders Cup team",
		ratio: 0.96,
		wide: [
			["left", 0.5, -0.62, 0.11],
			[-0.819, -0.011, 0.105],
		],
		tall: [
			["top", 0.1, -0.52, 0.17],
			[-0.103, -0.509, 0.139],
		],
	},
	{
		id: 27,
		label: "Pizza and board games at Harvey",
		ratio: 1.5,
		wide: [
			["bottom", 0.3, 0.08, 0.14],
			[0.25, 0.644, 0.176],
		],
		tall: [
			["top", 0.34, 0.16, 0.22],
			[-0.605, -0.469, 0.22],
		],
	},
	{
		id: 7,
		label: "Talking across the table",
		ratio: 0.983,
		wide: [
			["left", 0.16, 0.12, 0.12],
			[-0.549, 0.367, 0.132],
		],
		tall: [
			["bottom", 0.14, -0.5, 0.18],
			[0.092, 0.592, 0.136],
		],
	},
	{
		id: 16,
		label: "Rooftop mixer",
		ratio: 0.977,
		wide: [
			["top", 0.16, 0.12, 0.11],
			[0.028, -0.667, 0.105],
		],
		tall: [
			["top", 0.2, 0.5, 0.17],
			[0.226, -0.379, 0.122],
		],
	},
	{
		id: 28,
		label: "Stripe dinner",
		ratio: 1.5,
		wide: [
			["right", 0.3, -0.56, 0.14],
			[0.583, 0.522, 0.149],
		],
		tall: [
			["bottom", 0.4, -0.14, 0.24],
			[0.564, 0.711, 0.22],
		],
	},
	{
		id: 2,
		label: "Dinner by candlelight",
		ratio: 0.973,
		wide: [
			["left", 0.36, 0.66, 0.12],
			[-0.812, 0.4, 0.149],
		],
		tall: [
			["top", 0.06, -0.3, 0.18],
			[0.656, -0.355, 0.146],
		],
	},
	{
		id: 26,
		label: "Dinner with M13",
		ratio: 0.991,
		wide: [
			["bottom", 0.12, 0.5, 0.11],
			[-0.153, 0.822, 0.105],
		],
		tall: [
			["bottom", 0.24, 0.26, 0.18],
			[-0.072, 0.77, 0.132],
		],
	},
	{
		id: 11,
		label: "Dinner by the wine shelves",
		ratio: 1.333,
		wide: [
			["top", 0.4, -0.5, 0.14],
			[0.264, -0.5, 0.158],
		],
		tall: [
			["top", 0.52, -0.1, 0.2],
			[-0.267, -0.339, 0.174],
		],
	},
	{
		id: 29,
		label: "Dinner with Lerer Hippeau",
		ratio: 1,
		wide: [
			["right", 0.56, 0.28, 0.1],
			[0.854, 0.478, 0.097],
		],
		tall: [
			["bottom", 0.56, 0.5, 0.16],
			[0.297, 0.889, 0.122],
		],
	},
	{
		id: 10,
		label: "Boat party",
		ratio: 1.5,
		wide: [
			["top", 0.08, 0.44, 0.14],
			[0.514, -0.667, 0.184],
		],
		tall: [
			["bottom", 0.08, -0.1, 0.23],
			[-0.605, 0.777, 0.206],
		],
	},
];
