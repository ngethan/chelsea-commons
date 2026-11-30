import { contactFields, contactPatch } from "@/lib/contact-fields";
import { emailAddress } from "@/lib/email";
import { EXPERIENCE_KINDS, partialDate } from "@/lib/experience";
import { changedFields } from "@/lib/field-changes";
import { ROLES } from "@/lib/roles";
import { z } from "zod";

const uuid = z.uuid();
const text = z.string().trim().max(4000);
const shortText = z.string().trim().max(200);

const organizationRef = z.union([
	z.object({ id: uuid }),
	z.object({ name: shortText.min(1) }),
]);

const patch = contactPatch.shape;
const contactOperationFields = z.object({
	...patch,
	segment: patch.segment.describe(
		"network for the house's relationships; student for somebody who applied to the house or the talent network.",
	),
	pocs: patch.pocs.describe(
		"Who in the house holds the relationship: user ids from list_access, or first names, which are matched to the roster. More than one is fine.",
	),
});

export type ContactOperationFields = z.output<typeof contactOperationFields>;

const optionalShort = shortText.nullable().optional();

const currentFields = {
	organization: organizationRef.nullable().optional(),
	title: optionalShort.describe(
		"Their role, e.g. 'Principal' or 'Founder'. Not the company.",
	),
	university: optionalShort.describe("Where they study or studied."),
};

const entryDate = partialDate.describe(
	"YYYY-MM or YYYY. An entry with no dates sorts below every dated one, so give startOn for somebody's current role.",
);

type ContactFieldKey = keyof typeof contactFields.shape;
const CONTACT_FIELD_KEYS = Object.keys(
	contactFields.shape,
) as ContactFieldKey[];

export function contactValues<T extends Record<ContactFieldKey, unknown>>(
	row: T,
): Pick<T, ContactFieldKey> {
	return Object.fromEntries(
		CONTACT_FIELD_KEYS.map((key) => [key, row[key]]),
	) as Pick<T, ContactFieldKey>;
}

const organizationFields = z.object({
	name: shortText.min(1).optional(),
	domain: shortText.nullable().optional(),
	notes: text.nullable().optional(),
});

export const operationSchema = z.discriminatedUnion("op", [
	z
		.object({
			op: z.literal("create_contact"),
			...contactOperationFields.shape,
			...currentFields,
		})
		.refine((o) => Boolean(o.name || o.email), {
			message: "a contact needs a name or an email",
		}),
	z.object({
		op: z.literal("update_contact"),
		id: uuid,
		...contactOperationFields.shape,
	}),
	z.object({ op: z.literal("remove_contact"), id: uuid }),
	z.object({
		op: z.literal("add_experience"),
		contactId: uuid,
		kind: z.enum(EXPERIENCE_KINDS).describe("work, or education for a school."),
		organization: organizationRef,
		title: optionalShort.describe(
			"The role, or for education the degree and field.",
		),
		startOn: entryDate,
		endOn: entryDate,
	}),
	z.object({
		op: z.literal("log_interaction"),
		contactId: uuid,
		summary: text
			.min(1)
			.describe("What happened, in a sentence or two, past tense."),
		topic: shortText
			.nullable()
			.optional()
			.describe(
				"A short category, e.g. 'Investor update outreach', 'Meeting'.",
			),
		occurredAt: z
			.string()
			.date()
			.optional()
			.describe("YYYY-MM-DD. Today when omitted."),
	}),
	z.object({
		op: z.literal("create_organization"),
		...organizationFields.extend({ name: shortText.min(1) }).shape,
	}),
	z.object({
		op: z.literal("update_organization"),
		id: uuid,
		...organizationFields.shape,
	}),
	z.object({ op: z.literal("remove_organization"), id: uuid }),
	z.object({ op: z.literal("mark_as_letter"), id: uuid }),
	z.object({ op: z.literal("unmark_as_letter"), id: uuid }),
	z.object({
		op: z.literal("create_links"),
		postId: uuid,
		contactIds: z.array(uuid).min(1).max(500),
	}),
	z.object({ op: z.literal("revoke_link"), id: uuid }),
	z.object({
		op: z.literal("invite"),
		email: emailAddress,
		role: z.enum(ROLES).optional(),
	}),
	z.object({ op: z.literal("revoke_access"), id: uuid }),
	z.object({ op: z.literal("restore_access"), id: uuid }),
]);

export type Operation = z.output<typeof operationSchema>;
export type OperationKind = Operation["op"];

export const OPERATIONS = {
	create_contact: { label: "Add contact", effect: "add" },
	update_contact: { label: "Update contact", effect: "change" },
	remove_contact: { label: "Remove contact", effect: "remove" },
	add_experience: { label: "Add experience", effect: "add" },
	log_interaction: { label: "Log interaction", effect: "add" },
	create_organization: { label: "Add organization", effect: "add" },
	update_organization: { label: "Update organization", effect: "change" },
	remove_organization: { label: "Remove organization", effect: "remove" },
	mark_as_letter: { label: "Mark as letter", effect: "change" },
	unmark_as_letter: { label: "Unmark as letter", effect: "remove" },
	create_links: { label: "Mint links", effect: "add" },
	revoke_link: { label: "Revoke link", effect: "remove" },
	invite: { label: "Invite", effect: "add" },
	revoke_access: { label: "Revoke access", effect: "remove" },
	restore_access: { label: "Restore access", effect: "change" },
} as const satisfies Record<
	OperationKind,
	{ label: string; effect: "add" | "change" | "remove" }
>;

export function isDestructive(operation: Operation) {
	return OPERATIONS[operation.op].effect === "remove";
}

export const MAX_OPERATIONS = 200;

export const proposalInputSchema = z.object({
	summary: z
		.string()
		.trim()
		.min(1)
		.max(200)
		.describe(
			"One plain sentence saying what this does, e.g. 'Add 12 people from the paste and file them at Acme'. Shown as the card's title.",
		),
	operations: z.array(operationSchema).min(1).max(MAX_OPERATIONS),
});

export const proposalSchema = z.object({
	id: z.string(),
	summary: z.string(),
	operations: z.array(
		z.object({
			operation: operationSchema,
			label: z.string(),
			before: z.record(z.string(), z.unknown()).nullable(),
			organization: z
				.object({ id: z.string(), name: z.string() })
				.nullable()
				.optional(),
			warnings: z.array(z.string()),
		}),
	),
	destructive: z.boolean(),
});

export type Proposal = z.output<typeof proposalSchema>;
export type EnrichedOperation = Proposal["operations"][number];
export type BeforeSnapshot = EnrichedOperation["before"];

export const applyResultSchema = z.object({
	results: z.array(
		z.object({
			index: z.number(),
			ok: z.boolean(),
			message: z.string(),
			id: z.string().optional(),
		}),
	),
	applied: z.number(),
	failed: z.number(),
});

export type ApplyResult = z.output<typeof applyResultSchema>;
export type OperationResult = ApplyResult["results"][number];

type FieldKey = {
	[K in OperationKind]: keyof Extract<Operation, { op: K }>;
}[OperationKind];

const FIELD_LABEL: Partial<Record<FieldKey, string>> = {
	alternateEmails: "also",
	linkedinUrl: "LinkedIn",
	pocs: "POCs",
	occurredAt: "on",
	startOn: "from",
	endOn: "until",
};

export function fieldLabel(field: string) {
	const labels: Record<string, string | undefined> = FIELD_LABEL;
	return labels[field] ?? field;
}

const NOT_A_CHANGE = new Set(["op", "id", "postId", "contactIds", "contactId"]);

export function fieldChanges(operation: Operation, before: BeforeSnapshot) {
	return changedFields(
		before,
		operation,
		Object.keys(operation).filter((key) => !NOT_A_CHANGE.has(key)),
	);
}

export function summarizeCounts(operations: Operation[]) {
	const counts = { add: 0, change: 0, remove: 0 };
	for (const operation of operations)
		counts[OPERATIONS[operation.op].effect] += 1;
	return [
		counts.add && `${counts.add} added`,
		counts.change && `${counts.change} changed`,
		counts.remove && `${counts.remove} removed`,
	]
		.filter(Boolean)
		.join(", ");
}
