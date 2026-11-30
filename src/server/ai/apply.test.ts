import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";
import { applyOperations } from "./apply";
import type { ToolContext } from "./read-tools";

const ACME = "33333333-3333-4333-8333-333333333333";
const JANE = "11111111-1111-4111-8111-111111111111";

function fakeCaller() {
	const created: string[] = [];
	const calls: string[] = [];
	const caller = {
		contacts: {
			create: vi.fn(
				async (input: {
					email: string;
					experiences?: Array<{ kind: string; organizationId?: string | null }>;
				}) => {
					calls.push(`contacts.create ${input.email}`);
					if (input.email === "dupe@x.com")
						throw new TRPCError({
							code: "CONFLICT",
							message: "Somebody with that address is already on the list.",
						});
					return { id: `c-${input.email}`, name: null, email: input.email };
				},
			),
			update: vi.fn(async (input: Record<string, unknown>) => {
				calls.push(`contacts.update ${JSON.stringify(input)}`);
				return { id: input.id, name: "Jane", email: "jane@acme.com" };
			}),
			remove: vi.fn(async () => ({ deleted: true })),
		},
		experiences: {
			add: vi.fn(async (input: { contactId: string }) => ({
				id: `e-${input.contactId}`,
			})),
		},
		organizations: {
			list: vi.fn(async () => [
				{ id: ACME, name: "Acme" },
				...created.map((name, i) => ({ id: `org-${i}`, name })),
			]),
			create: vi.fn(async ({ name }: { name: string }) => {
				created.push(name);
				calls.push(`organizations.create ${name}`);
				return { id: `org-${created.length - 1}`, name };
			}),
			resolve: vi.fn(async ({ name }: { name: string }) => {
				if (name.toLowerCase() === "acme")
					return { id: ACME, name: "Acme", created: false };
				created.push(name);
				return { id: `org-${created.length - 1}`, name, created: true };
			}),
		},
		interactions: {
			create: vi.fn(
				async (input: {
					contactId: string;
					summary: string;
					occurredAt?: Date;
				}) => {
					calls.push(`interactions.create ${input.contactId}`);
					return { id: "i-1", ...input };
				},
			),
		},
	};
	return { caller, calls };
}

const context = (caller: unknown) =>
	({ ctx: {}, caller }) as unknown as ToolContext;

describe("applyOperations", () => {
	it("runs each operation through its procedure and reports per row", async () => {
		const { caller } = fakeCaller();
		const out = await applyOperations(
			[
				{ op: "create_contact", email: "new@x.com" },
				{ op: "create_contact", email: "dupe@x.com" },
				{ op: "update_contact", id: JANE, status: "committed" },
			],
			context(caller),
		);
		expect(out.applied).toBe(2);
		expect(out.failed).toBe(1);
		expect(out.results[1]).toMatchObject({
			index: 1,
			ok: false,
			message: expect.stringContaining("already on the list"),
		});
		expect(out.results[2]).toMatchObject({ ok: true, id: JANE });
	});

	it("resolves an organization by name without creating it", async () => {
		const { caller } = fakeCaller();
		await applyOperations(
			[
				{
					op: "create_contact",
					email: "a@x.com",
					organization: { name: "acme" },
				},
			],
			context(caller),
		);
		expect(caller.organizations.create).not.toHaveBeenCalled();
		expect(caller.organizations.resolve).toHaveBeenCalledWith({
			name: "acme",
			kind: "company",
		});
		expect(caller.contacts.create).toHaveBeenCalledWith({
			email: "a@x.com",
			experiences: [{ kind: "work", organizationId: ACME, title: undefined }],
		});
	});

	it("creates an unknown organization once for the whole proposal", async () => {
		const { caller } = fakeCaller();
		await applyOperations(
			[
				{
					op: "create_contact",
					email: "a@x.com",
					organization: { name: "Initech" },
				},
				{
					op: "create_contact",
					email: "b@x.com",
					organization: { name: "initech" },
				},
				{
					op: "add_experience",
					contactId: JANE,
					kind: "work",
					organization: { name: "Initech" },
					title: "Engineer",
					startOn: "2026-09",
					endOn: null,
				},
			],
			context(caller),
		);
		expect(caller.organizations.resolve).toHaveBeenCalledTimes(1);
		const ids = caller.contacts.create.mock.calls.map(
			([input]) => input.experiences?.[0]?.organizationId,
		);
		expect(ids).toEqual(["org-0", "org-0"]);
		expect(caller.experiences.add).toHaveBeenCalledWith({
			contactId: JANE,
			entry: {
				kind: "work",
				organizationId: "org-0",
				title: "Engineer",
				startOn: "2026-09",
				endOn: null,
			},
		});
	});

	it("asks for a school as a university, apart from a company of one name", async () => {
		const { caller } = fakeCaller();
		await applyOperations(
			[
				{
					op: "create_contact",
					email: "a@x.com",
					organization: { name: "Initech" },
					university: "Stanford",
				},
				{
					op: "add_experience",
					contactId: JANE,
					kind: "education",
					organization: { name: "Initech" },
					startOn: null,
					endOn: null,
				},
			],
			context(caller),
		);
		expect(caller.organizations.resolve.mock.calls).toEqual([
			[{ name: "Initech", kind: "company" }],
			[{ name: "Initech", kind: "university" }],
		]);
		expect(caller.contacts.create).toHaveBeenCalledWith({
			email: "a@x.com",
			experiences: [
				{ kind: "work", organizationId: "org-0", title: undefined },
				{ kind: "education", name: "Stanford" },
			],
		});
	});

	it("only sends the fields an update names", async () => {
		const { caller } = fakeCaller();
		await applyOperations(
			[{ op: "update_contact", id: JANE, tags: ["lp"] }],
			context(caller),
		);
		expect(caller.contacts.update).toHaveBeenCalledWith({
			id: JANE,
			tags: ["lp"],
		});
	});

	it("keeps going after a failure and does not hide it", async () => {
		const { caller, calls } = fakeCaller();
		const out = await applyOperations(
			[
				{ op: "create_contact", email: "dupe@x.com" },
				{ op: "create_contact", email: "after@x.com" },
			],
			context(caller),
		);
		expect(calls).toEqual([
			"contacts.create dupe@x.com",
			"contacts.create after@x.com",
		]);
		expect(out.results.map((r) => r.ok)).toEqual([false, true]);
	});
});

describe("log_interaction", () => {
	it("goes through the interactions procedure, dated at noon UTC", async () => {
		const { caller, calls } = fakeCaller();
		const out = await applyOperations(
			[
				{
					op: "log_interaction",
					contactId: JANE,
					summary: "Had a call.",
					occurredAt: "2026-06-02",
				},
			],
			context(caller),
		);
		expect(out.applied).toBe(1);
		expect(calls).toContain(`interactions.create ${JANE}`);
		const sent = caller.interactions.create.mock.calls[0][0];
		expect(sent.occurredAt?.toISOString()).toBe("2026-06-02T12:00:00.000Z");
	});
});
