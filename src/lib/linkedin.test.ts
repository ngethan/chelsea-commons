import { describe, expect, it } from "vitest";
import { linkedinProfile, linkedinValue } from "./linkedin";

describe("linkedinProfile", () => {
	it("reads every spelling of one profile as one key", () => {
		for (const typed of [
			"https://www.linkedin.com/in/jane-doe-123",
			"https://www.linkedin.com/in/jane-doe-123/",
			"http://linkedin.com/in/Jane-Doe-123",
			"linkedin.com/in/jane-doe-123?trk=public_profile",
			"www.linkedin.com/in/jane-doe-123/details/experience/",
			"https://uk.linkedin.com/in/jane-doe-123#about",
			"  https://ca.linkedin.com/in/JANE-DOE-123  ",
			"HTTPS://WWW.LINKEDIN.COM/in/jane-doe-123",
			"https://m.linkedin.com/in/jane-doe-123",
		])
			expect(linkedinProfile(typed)).toBe(
				"https://www.linkedin.com/in/jane-doe-123",
			);
	});

	it("keys a slug outside ASCII the way the URL parser encodes it", () => {
		expect(linkedinProfile("linkedin.com/in/josé-martí")).toBe(
			"https://www.linkedin.com/in/jos%c3%a9-mart%c3%ad",
		);
		expect(linkedinProfile("linkedin.com/in/jos%C3%A9-mart%C3%AD")).toBe(
			"https://www.linkedin.com/in/jos%c3%a9-mart%c3%ad",
		);
	});

	it("is null for anything that is not a person's profile", () => {
		for (const typed of [
			null,
			"",
			"linkedin.com",
			"https://www.linkedin.com/",
			"https://www.linkedin.com/company/ramp",
			"https://www.linkedin.com/in/",
			"https://www.linkedin.com/school/stanford",
			"https://lnkd.in/abc",
			"https://notlinkedin.com/in/jane",
			"https://linkedin.com.evil.example/in/jane",
			"jane doe",
			"N/A",
		])
			expect(linkedinProfile(typed)).toBeNull();
	});
});

describe("linkedinValue", () => {
	it("stores a profile as its key and anything else as typed", () => {
		expect(linkedinValue(" linkedin.com/in/Ada ")).toBe(
			"https://www.linkedin.com/in/ada",
		);
		expect(linkedinValue(" linkedin.com/company/ramp ")).toBe(
			"linkedin.com/company/ramp",
		);
		expect(linkedinValue("   ")).toBeNull();
	});
});
