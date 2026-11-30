import { describe, expect, it } from "vitest";
import { emailAddress, optionalEmailAddress } from "./email";

describe("emailAddress", () => {
	it("takes a padded, capitalised address as the plain one", () => {
		expect(emailAddress.parse("  Jane.Doe@Example.COM \n")).toBe(
			"jane.doe@example.com",
		);
	});

	it("refuses something that is not an address", () => {
		expect(emailAddress.safeParse(" jane at example ").success).toBe(false);
	});
});

describe("optionalEmailAddress", () => {
	it("reads blank, empty and missing as none", () => {
		expect(optionalEmailAddress.parse("   ")).toBeNull();
		expect(optionalEmailAddress.parse("")).toBeNull();
		expect(optionalEmailAddress.parse(undefined)).toBeNull();
	});

	it("trims before it checks", () => {
		expect(optionalEmailAddress.parse(" a@b.co ")).toBe("a@b.co");
		expect(optionalEmailAddress.safeParse("a@").success).toBe(false);
	});
});
