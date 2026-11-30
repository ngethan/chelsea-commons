import { describe, expect, it } from "vitest";
import { stillSettling, verifySvix } from "./resend-webhook";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const BODY = '{"test": 2432232314}';
const HEADERS = {
	id: "msg_p5jXN8AQM9LWM0D4loKWxJek",
	timestamp: "1614265330",
	signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
};
const AT = 1614265330 + 10;

describe("verifySvix", () => {
	it("accepts the documented example", () => {
		expect(verifySvix(SECRET, HEADERS, BODY, AT)).toBe(true);
	});

	it("accepts a list where any entry matches", () => {
		const signature = `v1,bm9wZQ== v2,abc ${HEADERS.signature}`;
		expect(verifySvix(SECRET, { ...HEADERS, signature }, BODY, AT)).toBe(true);
	});

	it("refuses a changed body, id or secret", () => {
		expect(verifySvix(SECRET, HEADERS, `${BODY} `, AT)).toBe(false);
		expect(verifySvix(SECRET, { ...HEADERS, id: "msg_x" }, BODY, AT)).toBe(
			false,
		);
		expect(verifySvix("whsec_c2VjcmV0", HEADERS, BODY, AT)).toBe(false);
	});

	it("refuses a delivery outside five minutes", () => {
		expect(verifySvix(SECRET, HEADERS, BODY, AT + 6 * 60)).toBe(false);
		expect(verifySvix(SECRET, HEADERS, BODY, 1614265330 - 6 * 60)).toBe(false);
	});

	it("refuses missing headers and unknown versions", () => {
		expect(verifySvix(SECRET, { ...HEADERS, signature: null }, BODY, AT)).toBe(
			false,
		);
		const v2 = HEADERS.signature.replace("v1,", "v2,");
		expect(verifySvix(SECRET, { ...HEADERS, signature: v2 }, BODY, AT)).toBe(
			false,
		);
	});
});

describe("stillSettling", () => {
	const sent = "2026-11-29T12:00:00.123456+00:00";
	const at = (minutes: number) =>
		Date.parse("2026-11-29T12:00:00Z") + minutes * 60_000;
	const event = {
		type: "email.bounced",
		data: { email_id: "x", created_at: sent },
	};

	it("asks for a redelivery for an hour after the email was made", () => {
		expect(stillSettling(event, at(0))).toBe(true);
		expect(stillSettling(event, at(59))).toBe(true);
	});

	it("lets an older one go, and one with no time at all", () => {
		expect(stillSettling(event, at(61))).toBe(false);
		expect(stillSettling({ type: "email.bounced", data: {} }, at(0))).toBe(
			false,
		);
	});
});
