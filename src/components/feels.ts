/**
 * TEMPORARY: four ways the ring can react to the cursor, compared with ?feel=1
 * to ?feel=4. Once one is chosen, move its numbers into PhotoOrbit.tsx and
 * delete this file and FeelSwitch.tsx.
 */
type Feel = {
	/** Radians a second a fast sweep can turn the ring. */
	spin: number;
	/** Whether the turn depends on where the cursor is, so circles stir it. */
	stir: boolean;
	/** Degrees the whole ring leans, and how far it opens, in a fast sweep. */
	gust: number;
	open: number;
	/** Degrees it leans toward a cursor at the edge of the screen. */
	reach: number;
	/** How hard a drag throws it, or null if it can't be dragged. */
	toss: number | null;
};

export const FEELS: Record<number, Feel> = {
	// Slightly calmer
	1: { spin: 1.7, stir: true, gust: 3, open: 0.5, reach: 0, toss: 0.35 },
	// Speed only
	2: { spin: 0.8, stir: false, gust: 0, open: 0, reach: 0, toss: 0.3 },
	// Slow lean
	3: { spin: 0, stir: false, gust: 0, open: 0, reach: 2, toss: 0.3 },
	// No cursor
	4: { spin: 0, stir: false, gust: 0, open: 0, reach: 0, toss: null },
};

export const chosen = { feel: 1 };
