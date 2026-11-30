import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
	MAX_OPERATIONS,
	OPERATIONS,
	fieldChanges,
	fieldLabel,
	isDestructive,
	operationSchema,
	proposalInputSchema,
	summarizeCounts,
} from "./ai-operations";
import { contactFields } from "./contact-fields";

describe("operationSchema", () => {
	it("normalises addresses the way the routers do", () => {
		const parsed = operationSchema.parse({
			op: "create_contact",
			email: "Jane@Example.COM",
		});
		expect(parsed).toMatchObject({ email: "jane@example.com" });
	});

	it("refuses an unknown kind", () => {
		expect(
			operationSchema.safeParse({ op: "drop_table", id: "x" }).success,
		).toBe(false);
	});

	it("refuses a status outside the pipeline", () => {
		expect(
			operationSchema.safeParse({
				op: "update_contact",
				id: "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a",
				status: "warm",
			}).success,
		).toBe(false);
	});

	it("takes an organization by id or by name, not by anything else", () => {
		const id = "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a";
		expect(
			operationSchema.safeParse({
				op: "create_contact",
				email: "a@b.co",
				organization: { id },
			}).success,
		).toBe(true);
		expect(
			operationSchema.safeParse({
				op: "create_contact",
				email: "a@b.co",
				organization: { name: "Acme" },
			}).success,
		).toBe(true);
		expect(
			operationSchema.safeParse({
				op: "create_contact",
				email: "a@b.co",
				organization: "Acme",
			}).success,
		).toBe(false);
	});

	it("caps a proposal", () => {
		const operations = Array.from({ length: MAX_OPERATIONS + 1 }, (_, i) => ({
			op: "create_contact",
			email: `p${i}@example.com`,
		}));
		expect(
			proposalInputSchema.safeParse({ summary: "Too many", operations })
				.success,
		).toBe(false);
	});
});

describe("isDestructive", () => {
	it("is every remove and revoke, and nothing else", () => {
		const id = "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a";
		expect(isDestructive({ op: "remove_contact", id })).toBe(true);
		expect(isDestructive({ op: "revoke_access", id })).toBe(true);
		expect(isDestructive({ op: "restore_access", id })).toBe(false);
		expect(isDestructive({ op: "update_contact", id, status: "passed" })).toBe(
			false,
		);
	});
});

describe("fieldChanges", () => {
	it("lists only the fields the operation names, and only those that move", () => {
		const changes = fieldChanges(
			{
				op: "update_contact",
				id: "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a",
				status: "committed",
				tags: ["advisor"],
			},
			{ status: "prospect", tags: ["advisor"], name: "Jane", notes: "x" },
		);
		expect(changes).toEqual([
			{ field: "status", from: "prospect", to: "committed" },
		]);
	});

	it("shows a clear as 'nothing'", () => {
		const changes = fieldChanges(
			{
				op: "update_contact",
				id: "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a",
				notes: null,
			},
			{ notes: "old" },
		);
		expect(changes).toEqual([{ field: "notes", from: "old", to: null }]);
	});

	it("names an organization reference by its name", () => {
		const changes = fieldChanges(
			{
				op: "create_contact",
				email: "a@b.co",
				organization: { name: "Acme" },
			},
			null,
		);
		expect(changes).toContainEqual({
			field: "organization",
			from: null,
			to: "Acme",
		});
	});
});

describe("summarizeCounts", () => {
	it("reads like a sentence fragment", () => {
		const id = "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a";
		expect(
			summarizeCounts([
				{ op: "create_contact", email: "a@b.co" },
				{ op: "create_contact", email: "c@d.co" },
				{ op: "update_contact", id, status: "passed" },
				{ op: "remove_contact", id },
			]),
		).toBe("2 added, 1 changed, 1 removed");
		expect(summarizeCounts([{ op: "invite", email: "e@f.co" }])).toBe(
			"1 added",
		);
	});
});

describe("people without an address", () => {
	const id = "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a";

	it("needs a name or an email, not both", () => {
		expect(operationSchema.safeParse({ op: "create_contact" }).success).toBe(
			false,
		);
		expect(
			operationSchema.safeParse({ op: "create_contact", name: "Ann" }).success,
		).toBe(true);
		expect(
			operationSchema.safeParse({ op: "create_contact", email: "ann@x.co" })
				.success,
		).toBe(true);
	});

	it("logs an interaction against a contact, dated as a day", () => {
		expect(
			operationSchema.parse({
				op: "log_interaction",
				contactId: id,
				summary: "Had a call.",
				topic: "Meeting",
				occurredAt: "2026-06-02",
			}),
		).toMatchObject({ op: "log_interaction", topic: "Meeting" });
		expect(
			operationSchema.safeParse({
				op: "log_interaction",
				contactId: id,
				summary: "Had a call.",
				occurredAt: "June 2",
			}).success,
		).toBe(false);
	});

	it("counts a logged interaction as something added", () => {
		expect(
			summarizeCounts([{ op: "log_interaction", contactId: id, summary: "x" }]),
		).toBe("1 added");
	});
});

describe("OPERATIONS", () => {
	it("describes every kind the schema takes, and no other", () => {
		const kinds = operationSchema.options.map((o) => o.shape.op.value).sort();
		expect(Object.keys(OPERATIONS).sort()).toEqual(kinds);
	});

	it("counts by effect, so a removal and an unmarking read alike", () => {
		const id = "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a";
		expect(
			summarizeCounts([
				{ op: "unmark_as_letter", id },
				{ op: "revoke_link", id },
				{ op: "restore_access", id },
				{ op: "create_links", postId: id, contactIds: [id] },
			]),
		).toBe("1 added, 1 changed, 2 removed");
		expect(isDestructive({ op: "unmark_as_letter", id })).toBe(true);
	});
});

describe("the contact fields", () => {
	const id = "7b1d2f1a-6c2e-4a7f-9a2b-0f6c1d2e3f4a";

	it("are the contacts router's, and where somebody is is experience", () => {
		const update = operationSchema.options.find(
			(o) => o.shape.op.value === "update_contact",
		);
		const keys = Object.keys(update?.shape ?? {}).sort();
		expect(keys).toEqual(
			["id", "op", ...Object.keys(contactFields.shape)].sort(),
		);
		expect(keys).not.toContain("organization");
	});

	it("trim, clear and key the way the routers do", () => {
		expect(
			operationSchema.parse({
				op: "update_contact",
				id,
				linkedinUrl: " linkedin.com/in/Ada-L/ ",
				phone: "(212) 555-0100",
				notes: "",
			}),
		).toEqual({
			op: "update_contact",
			id,
			linkedinUrl: "https://www.linkedin.com/in/ada-l",
			phone: "+12125550100",
			notes: null,
		});
	});

	it("refuse a phone that does not read as a number", () => {
		const parsed = operationSchema.safeParse({
			op: "update_contact",
			id,
			phone: "call me",
		});
		expect(parsed.success).toBe(false);
		expect(parsed.error?.issues[0]?.message).toBe(
			"That is not a phone number.",
		);
	});

	it("take a stint with partial dates, and refuse a date that is not one", () => {
		const stint = {
			op: "add_experience",
			contactId: id,
			kind: "work",
			organization: { name: "Ramp" },
			startOn: "2026-06",
			endOn: "2026",
		};
		expect(operationSchema.safeParse(stint).success).toBe(true);
		expect(
			operationSchema.safeParse({ ...stint, startOn: "June 2026" }).success,
		).toBe(false);
	});

	it("have a JSON Schema for the model, input side", () => {
		const json = JSON.stringify(
			z.toJSONSchema(proposalInputSchema, { io: "input" }),
		);
		for (const key of ["segment", "university", "linkedinUrl", "pocs"])
			expect(json).toContain(`"${key}"`);
	});

	it("are labelled on the card where the key is not the word", () => {
		expect(fieldLabel("linkedinUrl")).toBe("LinkedIn");
		expect(fieldLabel("university")).toBe("university");
		expect(fieldLabel("segment")).toBe("segment");
	});
});
