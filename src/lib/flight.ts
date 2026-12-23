export type View = {
	width: number;
	height: number;
	// Half the width and height of the area kept clear for the words.
	clearX: number;
	clearY: number;
};

// Which side of the words a photo passes, how far out it starts (0 beside the
// words, 1 at the screen edge), its place along that side (-1 to 1), and its
// size one unit away.
export type Lane = readonly [
	side: "left" | "right" | "top" | "bottom",
	out: number,
	along: number,
	size: number,
];
// Where the photo hangs once they are all together: its middle, from -1 to 1
// across the screen, and its size.
export type Spot = readonly [x: number, y: number, size: number];

// Photos appear this far away.
export const FAR = 5.6;

export const unit = (view: View) => Math.sqrt(view.width * view.height);

// The box a photo fills at a given distance, measured from the middle of the
// screen. The edge facing the words only ever moves away from them, so nothing
// crosses the text, and size levels off so nothing fills the screen.
export function fly(
	[side, out, along, size]: Lane,
	ratio: number,
	distance: number,
	view: View,
) {
	const width = (size * unit(view) * 1.65) / (distance + 0.65);
	const height = width / ratio;
	// Past the edge of the screen by a distance of 0.2, whatever the lane.
	const push = 0.11 * distance ** -1.4;
	const across = (along * (1 + 0.2 / distance)) / 2;
	const sign = side === "left" || side === "top" ? -1 : 1;
	if (side === "left" || side === "right") {
		const inner = view.clearX + (out + push) * (view.width / 2 - view.clearX);
		return {
			x: sign * (inner + width / 2),
			y: across * view.height,
			width,
			height,
		};
	}
	const inner = view.clearY + (out + push) * (view.height / 2 - view.clearY);
	return {
		x: across * view.width,
		y: sign * (inner + height / 2),
		width,
		height,
	};
}

export function hang([x, y, size]: Spot, ratio: number, view: View) {
	const width = size * unit(view);
	return {
		x: (x * view.width) / 2,
		y: (y * view.height) / 2,
		width,
		height: width / ratio,
	};
}

// Ease `from` towards `to` like a heavy object on a soft spring, never faster
// than `limit` per second, so a hard flick still arrives gently.
export function glide(
	from: number,
	to: number,
	velocity: number,
	limit: number,
	dt: number,
) {
	const time = 0.26;
	const rate = 2 / time;
	const reach = limit * time;
	const gap = Math.max(-reach, Math.min(reach, from - to));
	const pull = (velocity + rate * gap) * dt;
	const fade = Math.exp(-rate * dt);
	return {
		value: from - gap + (gap + pull) * fade,
		velocity: (velocity - rate * pull) * fade,
	};
}
