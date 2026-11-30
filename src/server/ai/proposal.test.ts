import { describe, expect, it } from "vitest";
import { validateProposal } from "./proposal";
import type { ToolContext } from "./read-tools";

const IDS = {
	jane: "11111111-1111-4111-8111-111111111111",
	sam: "22222222-2222-4222-8222-222222222222",
	acme: "33333333-3333-4333-8333-333333333333",
	globex: "44444444-4444-4444-8444-444444444444",
	letter: "55555555-5555-4555-8555-555555555555",
	draft: "88888888-8888-4888-8888-888888888888",
	me: "66666666-6666-4666-8666-666666666666",
	them: "77777777-7777-4777-8777-777777777777",
	nobody: "99999999-9999-4999-8999-999999999999",
};

const contacts = [
	{
		id: IDS.jane,
		name: "Jane Doe",
		email: "jane@acme.com",
		phone: null,
		status: "prospect",
		tags: ["advisor"],
		createdAt: new Date(),
		organizationId: IDS.acme,
		organizationName: "Acme",
	},
	{
		id: IDS.sam,
		name: null,
		email: "sam@globex.com",
		phone: null,
		status: "committed",
		tags: [],
		createdAt: new Date(),
		organizationId: null,
		organizationName: null,
	},
];

function fakeContext(
	overrides: {
		alternates?: Record<string, string[]>;
		twins?: Array<{ id: string; name: string | null; email: string | null }>;
		profiles?: Record<string, string>;
	} = {},
) {
	const holders = contacts.map((c) => ({
		id: c.id,
		name: c.name,
		email: c.email,
		alternateEmails: overrides.alternates?.[c.id] ?? [],
		linkedinUrl: overrides.profiles?.[c.id] ?? null,
		createdAt: c.createdAt,
	}));
	const query = (rows: unknown[]) => {
		const chain = {
			from: () => chain,
			where: () => chain,
			innerJoin: () => chain,
			leftJoin: () => chain,
			orderBy: () => chain,
			limit: () => chain,
			// biome-ignore lint/suspicious/noThenProperty: drizzle's query builder is a thenable, and the validator awaits it directly; the fake has to be one too.
			then: (
				resolve: (v: unknown) => unknown,
				reject?: (e: unknown) => unknown,
			) => Promise.resolve(rows).then(resolve, reject),
		};
		return chain;
	};
	const caller = {
		contacts: {
			all: async () => contacts,
			byId: async ({ id }: { id: string }) => ({
				contact: {
					...contacts.find((c) => c.id === id),
					notes: "met at the house",
					alternateEmails: [],
				},
				organization: id === IDS.jane ? { id: IDS.acme, name: "Acme" } : null,
			}),
		},
		organizations: {
			all: async () => [
				{
					id: IDS.acme,
					name: "Acme",
					domain: "acme.com",
					notes: null,
					kind: "company",
					aliases: [],
					contacts: 1,
				},
				{
					id: IDS.globex,
					name: "Globex",
					domain: null,
					notes: null,
					kind: "company",
					aliases: [],
					contacts: 0,
				},
			],
		},
		posts: {
			list: async () => [
				{
					id: IDS.letter,
					slug: "summer",
					name: "Summer letter",
					kind: "letter",
					status: "published",
					recipients: 1,
					opened: 0,
				},
				{
					id: IDS.draft,
					slug: "fall",
					name: "Fall letter",
					kind: "post",
					status: "draft",
					recipients: 0,
					opened: 0,
				},
			],
			byId: async () => ({
				post: { id: IDS.letter },
				recipients: [{ contactId: IDS.jane }],
			}),
		},
		access: {
			list: async () => [
				{
					id: IDS.me,
					email: "me@example.com",
					revokedAt: null,
					isYou: true,
					signedInAt: new Date(),
				},
				{
					id: IDS.them,
					email: "them@example.com",
					revokedAt: new Date(),
					isYou: false,
					signedInAt: null,
				},
			],
		},
	};
	return {
		ctx: {
			db: {
				select: (fields: Record<string, unknown>) =>
					query(
						"organizationName" in fields ? (overrides.twins ?? []) : holders,
					),
			},
			user: { id: "u", email: "me@example.com" },
		},
		caller,
	} as unknown as ToolContext;
}

const propose = (operations: unknown[], tc = fakeContext()) =>
	validateProposal("toolu_1", { summary: "Test", operations }, tc);

describe("validateProposal", () => {
	it("rejects input that is not a proposal, naming the field", async () => {
		const out = await validateProposal(
			"t",
			{ summary: "", operations: [] },
			fakeContext(),
		);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors.join("\n")).toMatch(/summary|operations/);
	});

	it("refuses to add somebody already on the list, pointing at them", async () => {
		const out = await propose([
			{ op: "create_contact", email: "JANE@acme.com" },
		]);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors[0]).toContain(IDS.jane);
	});

	it("recognises an old address as the same person", async () => {
		const out = await propose(
			[{ op: "create_contact", email: "jane@oldjob.com" }],
			fakeContext({ alternates: { [IDS.jane]: ["jane@oldjob.com"] } }),
		);
		expect(out.ok).toBe(false);
	});

	it("recognises somebody by their LinkedIn profile under a new address", async () => {
		const out = await propose(
			[
				{
					op: "create_contact",
					email: "jane@newjob.com",
					linkedinUrl: "https://uk.linkedin.com/in/Jane-Doe/?trk=x",
				},
			],
			fakeContext({
				profiles: { [IDS.jane]: "https://www.linkedin.com/in/jane-doe" },
			}),
		);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors[0]).toContain(IDS.jane);
	});

	it("checks a new entry's person and names the organization it would make", async () => {
		const out = await propose([
			{
				op: "add_experience",
				contactId: IDS.jane,
				kind: "work",
				organization: { name: "Initech" },
				title: "Engineer",
				startOn: "2026-09",
			},
			{
				op: "add_experience",
				contactId: IDS.nobody,
				kind: "work",
				organization: { id: IDS.acme },
			},
		]);
		expect(out.ok).toBe(false);
		if (!out.ok)
			expect(out.errors).toEqual([
				`operation 2 (add_experience): no live contact has the id ${IDS.nobody}`,
			]);
	});

	it("catches the same address twice in one proposal", async () => {
		const out = await propose([
			{ op: "create_contact", email: "new@x.com" },
			{ op: "create_contact", email: "New@x.com" },
		]);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors[0]).toMatch(/twice/);
	});

	it("snapshots what a contact looks like before an update", async () => {
		const out = await propose([
			{ op: "update_contact", id: IDS.jane, status: "committed" },
		]);
		expect(out.ok).toBe(true);
		if (out.ok) {
			expect(out.proposal.operations[0].label).toBe("Jane Doe");
			expect(out.proposal.operations[0].before).toMatchObject({
				status: "prospect",
				notes: "met at the house",
			});
			expect(out.proposal.destructive).toBe(false);
		}
	});

	it("resolves an organization by name, and says when it would be new", async () => {
		const out = await propose([
			{
				op: "create_contact",
				email: "a@x.com",
				organization: { name: "acme" },
			},
			{
				op: "create_contact",
				email: "b@x.com",
				organization: { name: "Initech" },
			},
		]);
		expect(out.ok).toBe(true);
		if (out.ok) {
			expect(out.proposal.operations[0].organization).toEqual({
				id: IDS.acme,
				name: "Acme",
			});
			expect(out.proposal.operations[1].organization).toBeNull();
			expect(out.proposal.operations[1].warnings[0]).toMatch(
				/Creates the organization "Initech"/,
			);
		}
	});

	it("does not warn about an organization the same proposal creates", async () => {
		const out = await propose([
			{ op: "create_organization", name: "Initech" },
			{
				op: "create_contact",
				email: "b@x.com",
				organization: { name: "initech" },
			},
		]);
		expect(out.ok).toBe(true);
		if (out.ok) expect(out.proposal.operations[1].warnings).toEqual([]);
	});

	it("refuses an id that is nobody", async () => {
		const out = await propose([{ op: "remove_contact", id: IDS.nobody }]);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors[0]).toMatch(/no live contact/);
	});

	it("marks a proposal with a removal as destructive", async () => {
		const out = await propose([
			{ op: "update_contact", id: IDS.sam, tags: ["lp"] },
			{ op: "remove_contact", id: IDS.jane },
		]);
		expect(out.ok).toBe(true);
		if (out.ok) expect(out.proposal.destructive).toBe(true);
	});

	it("will not unmark a letter that has links out", async () => {
		const out = await propose([{ op: "unmark_as_letter", id: IDS.letter }]);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors[0]).toMatch(/links out/);
	});

	it("only marks a post that is not a letter yet, and says if it is a draft", async () => {
		expect((await propose([{ op: "mark_as_letter", id: IDS.letter }])).ok).toBe(
			false,
		);
		const out = await propose([{ op: "mark_as_letter", id: IDS.draft }]);
		expect(out.ok).toBe(true);
		if (out.ok)
			expect(out.proposal.operations[0].warnings[0]).toMatch(/still a draft/);
	});

	it("notes who already has a link when minting more", async () => {
		const out = await propose([
			{
				op: "create_links",
				postId: IDS.letter,
				contactIds: [IDS.jane, IDS.sam],
			},
		]);
		expect(out.ok).toBe(true);
		if (out.ok)
			expect(out.proposal.operations[0].warnings[0]).toMatch(
				/1 of them already/,
			);
	});

	it("will not revoke your own access", async () => {
		const out = await propose([{ op: "revoke_access", id: IDS.me }]);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.errors[0]).toMatch(/your own account/);
	});

	it("restores only what is revoked", async () => {
		expect((await propose([{ op: "restore_access", id: IDS.me }])).ok).toBe(
			false,
		);
		expect((await propose([{ op: "restore_access", id: IDS.them }])).ok).toBe(
			true,
		);
	});

	it("reports every problem at once, numbered", async () => {
		const out = await propose([
			{ op: "remove_contact", id: IDS.nobody },
			{ op: "create_contact", email: "jane@acme.com" },
		]);
		expect(out.ok).toBe(false);
		if (!out.ok) {
			expect(out.errors).toHaveLength(2);
			expect(out.errors[0]).toMatch(/^operation 1/);
			expect(out.errors[1]).toMatch(/^operation 2/);
		}
	});
});

describe("names without addresses", () => {
	it("warns, rather than refuses, when somebody alike is already on the list", async () => {
		const out = await propose(
			[{ op: "create_contact", name: "jane doe" }],
			fakeContext({
				twins: [{ id: IDS.jane, name: "Jane Doe", email: "jane@acme.com" }],
			}),
		);
		expect(out.ok).toBe(true);
		if (out.ok) {
			expect(out.proposal.operations[0].label).toBe("jane doe");
			expect(out.proposal.operations[0].warnings[0]).toContain("Jane Doe");
		}
	});

	it("logs only against somebody live, and names them on the card", async () => {
		const ok = await propose([
			{ op: "log_interaction", contactId: IDS.jane, summary: "Had a call." },
		]);
		expect(ok.ok).toBe(true);
		if (ok.ok) expect(ok.proposal.operations[0].label).toBe("Jane Doe");

		const bad = await propose([
			{ op: "log_interaction", contactId: IDS.nobody, summary: "Had a call." },
		]);
		expect(bad.ok).toBe(false);
	});
});
