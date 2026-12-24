/** "2026-12-02" as the event's own day, wherever the visitor is. */
function day(date: string) {
	const [y, m, d] = date.split("-").map(Number);
	return new Date(y, m - 1, d);
}

export const formatLongDate = (date: string) =>
	day(date).toLocaleDateString("en-US", {
		weekday: "long",
		month: "long",
		day: "numeric",
	});

export const formatShortDate = (date: string) =>
	day(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
