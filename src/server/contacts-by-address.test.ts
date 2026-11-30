import { describe, expect, it } from "vitest";
import {
	identify,
	ownersByAddress,
	ownersByLinkedin,
	rethrowIdentityTaken,
} from "./contacts-by-address";

const ada = {
	id: "ada",
	email: "ada@old.com",
	alternateEmails: ["ada@older.com"],
	linkedinUrl: "https://www.linkedin.com/in/ada",
	createdAt: new Date("2026-01-01"),
};
const sam = {
	id: "sam",
	email: "sam@x.com",
	alternateEmails: [],
	linkedinUrl: "https://www.linkedin.com/in/sam",
	createdAt: new Date("2026-02-01"),
};
const rows = [ada, sam];
const byAddress = ownersByAddress(rows);
const byLinkedin = ownersByLinkedin(rows);
const who = (email: string | null, linkedinUrl: string | null) => {
	const out = identify({ email, linkedinUrl }, byAddress, byLinkedin);
	return {
		owner: out.owner?.id ?? null,
		via: out.via,
		conflict: out.conflict?.id ?? null,
	};
};

describe("identify", () => {
	it("finds somebody by an address or an alternate, case aside", () => {
		expect(who("ADA@old.com", null)).toEqual({
			owner: "ada",
			via: "email",
			conflict: null,
		});
		expect(who("ada@older.com", null)).toMatchObject({ owner: "ada" });
	});

	it("finds somebody by their profile under a new address, however typed", () => {
		expect(who("ada@new.com", "uk.linkedin.com/in/ADA/?trk=x")).toEqual({
			owner: "ada",
			via: "linkedin",
			conflict: null,
		});
	});

	it("attaches by address when the profile is another person's, and says who", () => {
		expect(who("sam@x.com", "https://www.linkedin.com/in/ada")).toEqual({
			owner: "sam",
			via: "email",
			conflict: "ada",
		});
	});

	it("is nobody for a new address and a page that is not a profile", () => {
		expect(who("new@x.com", "linkedin.com/company/ada")).toEqual({
			owner: null,
			via: null,
			conflict: null,
		});
	});

	it("gives a profile two rows share to the older one", () => {
		const twin = { ...ada, id: "ada2", createdAt: new Date("2026-06-01") };
		const owners = ownersByLinkedin([twin, ada]);
		expect(owners.get("https://www.linkedin.com/in/ada")?.id).toBe("ada");
	});
});

describe("rethrowIdentityTaken", () => {
	const refused = (constraint: string) =>
		new Error("batch failed", {
			cause: Object.assign(new Error("duplicate key"), { constraint }),
		});

	it("names whichever identity the database refused", () => {
		expect(() =>
			rethrowIdentityTaken(refused("one_contact_per_email")),
		).toThrow("Somebody with that address is already on the list.");
		expect(() =>
			rethrowIdentityTaken(refused("one_contact_per_linkedin")),
		).toThrow("Somebody with that LinkedIn profile is already on the list.");
	});

	it("passes anything else through", () => {
		const other = refused("contact_phone_e164");
		expect(() => rethrowIdentityTaken(other)).toThrow(other);
	});
});
