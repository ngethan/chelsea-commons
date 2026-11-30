import { describe, expect, it } from "vitest";
import {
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
