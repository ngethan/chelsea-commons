import { describe, expect, it } from "vitest";
import {
	dateOfDay,
	dayOf,
	formatDate,
	formatDateTime,
	formatMonthDay,
	formatMonthDayTime,
} from "./format";

const at = new Date(2026, 2, 4, 15, 5);

describe("date formats", () => {
	it("prints each shape", () => {
		expect(formatDate(at)).toBe("Mar 4, 2026");
		expect(formatMonthDay(at)).toBe("Mar 4");
		expect(formatMonthDayTime(at)).toBe("Mar 4, 3:05 PM");
		expect(formatDateTime(at)).toBe("Mar 4, 2026, 3:05 PM");
	});

	it("reads the ISO string a query hands back", () => {
		expect(formatDate(at.toISOString())).toBe("Mar 4, 2026");
	});

	it("prints a dash for nothing", () => {
		expect(formatDate(null)).toBe("—");
		expect(formatMonthDay(undefined)).toBe("—");
		expect(formatMonthDayTime("")).toBe("—");
	});
});

describe("calendar days", () => {
	it("names the local day, late at night too", () => {
		expect(dayOf(new Date(2026, 10, 30, 23, 30))).toBe("2026-11-30");
		expect(dayOf(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
	});

	it("reads a day back as the same local day", () => {
		expect(dayOf(dateOfDay("2026-03-08"))).toBe("2026-03-08");
		expect(dateOfDay("2026-11-01").getDate()).toBe(1);
	});
});
