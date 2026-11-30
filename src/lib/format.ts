type When = Date | string | null | undefined;

const shape =
	(options: Intl.DateTimeFormatOptions) =>
	(value: When): string =>
		value ? new Date(value).toLocaleString("en-US", options) : "—";

export const formatDate = shape({
	month: "short",
	day: "numeric",
	year: "numeric",
});

export const formatMonthDay = shape({ month: "short", day: "numeric" });

export const formatMonthDayTime = shape({
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

export const formatDateTime = shape({
	month: "short",
	day: "numeric",
	year: "numeric",
	hour: "numeric",
	minute: "2-digit",
});
