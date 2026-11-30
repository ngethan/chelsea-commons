import { describe, expect, it } from "vitest";
import { contactUpdateInput } from "./contacts";

const ID = "11111111-1111-4111-8111-111111111111";

describe("contactUpdateInput", () => {
	it("carries only the fields it was given", () => {
		expect(contactUpdateInput.parse({ id: ID, tags: ["advisor"] })).toEqual({
			id: ID,
			tags: ["advisor"],
		});
	});

	it("takes a segment, keys a LinkedIn profile and reads a phone", () => {
		expect(
			contactUpdateInput.parse({
				id: ID,
				segment: "student",
				linkedinUrl: "https://ca.linkedin.com/in/Ada-L?x=1",
				phone: "1 (212) 555-0100",
			}),
		).toEqual({
			id: ID,
			segment: "student",
			linkedinUrl: "https://www.linkedin.com/in/ada-l",
			phone: "+12125550100",
		});
	});

	it("keeps a LinkedIn that is not a profile as typed, and refuses a phone that is not one", () => {
		expect(
			contactUpdateInput.parse({
				id: ID,
				linkedinUrl: "linkedin.com/company/ramp",
			}),
		).toEqual({ id: ID, linkedinUrl: "linkedin.com/company/ramp" });
		expect(() => contactUpdateInput.parse({ id: ID, phone: "12" })).toThrow(
			"That is not a phone number.",
		);
	});

	it("has no company, title or university: those are experience", () => {
		expect(
			contactUpdateInput.parse({
				id: ID,
				title: "Founder",
				organizationId: ID,
				university: "Stanford",
			}),
		).toEqual({ id: ID });
	});

	it("refuses a segment that does not exist", () => {
		expect(() =>
			contactUpdateInput.parse({ id: ID, segment: "investor" }),
		).toThrow();
	});
});
