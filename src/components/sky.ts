export const cities = [
	{
		name: "San Francisco",
		zone: "America/Los_Angeles",
		lat: 37.77,
		lon: -122.42,
	},
	{ name: "New York", zone: "America/New_York", lat: 40.71, lon: -74.01 },
] as const;

const rad = Math.PI / 180;

export function sunAt(date: Date, { lat, lon }: (typeof cities)[number]) {
	// Approximate solar coordinates from days since J2000. UTC avoids DST shifts.
	const days = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;
	const anomaly = (357.529 + 0.98560028 * days) * rad;
	const longitude =
		(280.459 +
			0.98564736 * days +
			1.915 * Math.sin(anomaly) +
			0.02 * Math.sin(2 * anomaly)) *
		rad;
	const tilt = 23.439 * rad;
	const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
	const ascension = Math.atan2(
		Math.cos(tilt) * Math.sin(longitude),
		Math.cos(longitude),
	);
	const angle = (280.46 + 360.985647 * days + lon) * rad - ascension;
	const elevation =
		Math.asin(
			Math.sin(lat * rad) * Math.sin(declination) +
				Math.cos(lat * rad) * Math.cos(declination) * Math.cos(angle),
		) / rad;
	return { elevation, west: Math.sin(angle) };
}
