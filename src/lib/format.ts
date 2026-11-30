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

export const formatDay = (day: string | null | undefined) =>
	day ? formatDate(`${day}T00:00`) : "—";

export const dayOf = (date: Date) =>
	[
		date.getFullYear(),
		String(date.getMonth() + 1).padStart(2, "0"),
		String(date.getDate()).padStart(2, "0"),
	].join("-");

export const dateOfDay = (day: string) => {
	const [year, month, date] = day.split("-").map(Number);
	return new Date(year, month - 1, date);
};
