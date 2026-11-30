import { contact as contactTable, user } from "@/db/schema";
import { contactValues } from "@/lib/ai-operations";
import { SEGMENTS } from "@/lib/segment";
import { CONTACT_STATUSES, STATUS_LABEL } from "@/lib/status";
import {
	holdsAnyAddress,
	ownersByAddress,
	planPaste,
} from "@/server/contacts-by-address";
import { search } from "@/server/search";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import type { Caller, SignedIn } from "./caller";

export type ToolContext = { ctx: SignedIn; caller: Caller };

export type Answer = { ok: boolean; summary: string; content: string };

const RESULT_CAP = 60_000;

function truncate(text: string) {
	if (text.length <= RESULT_CAP) return text;
	return `${text.slice(0, RESULT_CAP)}\n…[cut at ${RESULT_CAP} characters; ask for less]`;
}

async function pocNames(ctx: SignedIn) {
	const rows = await ctx.db.select({ id: user.id, name: user.name }).from(user);
	const names = new Map(rows.map((r) => [r.id, r.name]));
	return (value: string) => names.get(value) ?? value;
}

export type ReadTool<Name extends string = string> = {
	name: Name;
	description: string;
	schema: z.ZodObject;
	label: (input: unknown) => string;
	run: (input: unknown, tc: ToolContext) => Promise<Answer>;
};

function define<const Name extends string, Schema extends z.ZodObject>(tool: {
	name: Name;
	description: string;
	schema: Schema;
	label: (input: z.output<Schema>) => string;
	run: (
		input: z.output<Schema>,
		tc: ToolContext,
	) => Promise<{ summary: string; content: unknown }>;
}): ReadTool<Name> {
	return {
		name: tool.name,
		description: tool.description,
		schema: tool.schema,
		label(input) {
			const parsed = tool.schema.safeParse(input);
			return parsed.success ? tool.label(parsed.data) : tool.name;
		},
		async run(input, tc) {
			const parsed = tool.schema.safeParse(input);
			if (!parsed.success) {
				return {
					ok: false,
					summary: "bad input",
					content: `Bad input: ${parsed.error.issues
						.map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
						.join("; ")}`,
				};
			}
			try {
				const { summary, content } = await tool.run(parsed.data, tc);
				return {
					ok: true,
					summary,
					content: truncate(JSON.stringify(content)),
				};
			} catch (err) {
				console.error(`[ai] ${tool.name} failed`, err);
				return {
					ok: false,
					summary: "failed",
					content: err instanceof Error ? err.message : "The lookup failed.",
				};
			}
		},
	};
}

const plural = (n: number, word: string) =>
	`${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;

const day = (value: Date | string | null | undefined) =>
	value ? new Date(value).toISOString().slice(0, 10) : null;

const LIST_CAP = 150;

export const listContacts = define({
	name: "list_contacts",
	description:
		"Every live contact, optionally narrowed. Use this for counting, grouping and 'who is...' questions. Matches are exact on segment, status and organization and case-insensitive substrings on tag, poc and query (query looks at name, email, title, organization, tags and POCs). Each row carries lastTouch, the date of the latest logged interaction. Returns at most 150 rows plus the total; narrow the filters if the total is larger.",
	schema: z.object({
		segment: z
			.enum(SEGMENTS)
			.optional()
			.describe("network or student. Omit for everybody."),
		status: z.enum(CONTACT_STATUSES).optional(),
		tag: z.string().optional(),
		poc: z
			.string()
			.optional()
			.describe("Somebody in the house who holds the relationship."),
		organization: z
			.string()
			.optional()
			.describe("An organization id or its exact name."),
		query: z.string().optional(),
		includeNotes: z.boolean().optional().default(false),
	}),
	label(input) {
		const parts = [
			input.segment,
			input.status,
			input.tag && `tag ${input.tag}`,
			input.poc && `held by ${input.poc}`,
			input.organization,
			input.query && `"${input.query}"`,
		].filter(Boolean);
		return parts.length
			? `Listed contacts: ${parts.join(", ")}`
			: "Listed contacts";
	},
	async run(input, { ctx, caller }) {
		const rows = await caller.contacts.all({ segment: input.segment });
		const needle = input.query?.trim().toLowerCase();
		const tag = input.tag?.trim().toLowerCase();
		const poc = input.poc?.trim().toLowerCase();
		const org = input.organization?.trim().toLowerCase();
		const pocName = await pocNames(ctx);

		const matched = rows.filter((row) => {
			if (input.status && row.status !== input.status) return false;
			if (
				org &&
				row.organizationId?.toLowerCase() !== org &&
				row.organizationName?.toLowerCase() !== org
			)
				return false;
			if (tag && !row.tags.some((t) => t.toLowerCase().includes(tag)))
				return false;
			if (poc && !row.pocs.some((p) => pocName(p).toLowerCase().includes(poc)))
				return false;
			if (
				needle &&
				![
					row.name,
					row.email,
					row.title,
					row.organizationName,
					...row.tags,
					...row.pocs.map(pocName),
				]
					.filter(Boolean)
					.some((field) => String(field).toLowerCase().includes(needle))
			)
				return false;
			return true;
		});

		let notes: Map<string, string | null> | null = null;
		if (input.includeNotes && matched.length > 0) {
			const ids = matched.slice(0, LIST_CAP).map((row) => row.id);
			const withNotes = await ctx.db
				.select({ id: contactTable.id, notes: contactTable.notes })
				.from(contactTable)
				.where(inArray(contactTable.id, ids));
			notes = new Map(withNotes.map((row) => [row.id, row.notes]));
		}

		return {
			summary: plural(matched.length, "contact"),
			content: {
				total: matched.length,
				shown: Math.min(matched.length, LIST_CAP),
				contacts: matched
					.slice(0, LIST_CAP)
					.map(({ createdAt, organizationName, lastTouch, ...row }) => ({
						...row,
						pocs: row.pocs.map(pocName),
						organization: organizationName,
						lastTouch: lastTouch ? lastTouch.slice(0, 10) : null,
						addedOn: day(createdAt),
						...(notes ? { notes: notes.get(row.id) ?? null } : {}),
					})),
			},
		};
	},
});

export const getContact = define({
	name: "get_contact",
	description:
		"One person in full: every field, their organization and every experience entry (work and education, newest first), their applications with every answer, the tracked links they were sent with click counts, and the recent history of edits and opens. Give an id or an email; an email finds them by an alternate address too.",
	schema: z.object({
		id: z.uuid().optional(),
		email: z.string().optional(),
	}),
	label: (input) => `Looked up ${input.email?.trim() || "a contact"}`,
	async run(input, { ctx, caller }) {
		let id = input.id;
		if (!id && input.email) {
			const needle = input.email.trim().toLowerCase();
			const holders = await ctx.db
				.select({
					id: contactTable.id,
					email: contactTable.email,
					alternateEmails: contactTable.alternateEmails,
				})
				.from(contactTable)
				.where(holdsAnyAddress([needle]));
			id = ownersByAddress(holders).get(needle)?.id;
			if (!id) {
				return {
					summary: "no match",
					content: { error: `Nobody on the list has the address ${needle}.` },
				};
			}
		}
		if (!id) {
			return {
				summary: "no id",
				content: { error: "Give an id or an email." },
			};
		}

		const [
			{ contact, organization },
			links,
			timeline,
			logged,
			applications,
			pocName,
			experience,
		] = await Promise.all([
			caller.contacts.byId({ id }),
			caller.links.byContact({ contactId: id }),
			caller.contacts.timeline({ id }),
			caller.interactions.byContact({ contactId: id }),
			caller.applications.byContact({ contactId: id }),
			pocNames(ctx),
			caller.experiences.byContact({ contactId: id }),
		]);

		return {
			summary: contact.name || contact.email || "Unnamed",
			content: {
				id: contact.id,
				...contactValues(contact),
				title: contact.title,
				university: contact.university,
				phoneUnverified: contact.phoneUnverified,
				experience: experience.map((e) => ({
					kind: e.kind,
					organization: e.organizationName ?? e.name,
					organizationId: e.organizationId,
					title: e.title,
					startOn: e.startOn,
					endOn: e.endOn,
				})),
				pocs: contact.pocs.map(pocName),
				unsubscribed: contact.unsubscribedAt !== null,
				interactions: logged.map((i) => ({
					id: i.id,
					on: day(i.occurredAt),
					topic: i.topic,
					summary: i.summary,
				})),
				applications: applications.map((a) => ({
					program: a.program,
					cycle: a.cycle,
					stage: a.stage,
					submittedOn: a.submittedAt ? day(a.submittedAt) : null,
					answers: a.answers,
				})),
				organization: organization
					? { id: organization.id, name: organization.name }
					: null,
				addedOn: day(contact.createdAt),
				deleted: contact.deletedAt !== null,
				links: links.map((l) => ({
					id: l.id,
					post: l.postName,
					postId: l.postId,
					clicks: l.clicks,
					revoked: l.revokedAt !== null,
					sentOn: day(l.createdAt),
				})),
				history: timeline.slice(0, 25).map((e) => ({
					on: day(e.at),
					what:
						e.kind === "click"
							? `opened "${e.postName}"${e.automated ? " (automated)" : ""}`
							: e.kind === "interaction"
								? `logged ${e.topic ? `${e.topic}: ` : ""}${e.summary}`
								: e.field
									? `${e.field}: ${e.oldValue ?? "nothing"} → ${e.newValue ?? "nothing"}`
									: e.verb,
					by: e.kind === "edit" ? e.actorName : null,
				})),
			},
		};
	},
});

export const listOrganizations = define({
	name: "list_organizations",
	description:
		"Every organization with its domain and how many live contacts it has. Optional case-insensitive filter on name or domain.",
	schema: z.object({ query: z.string().optional() }),
	label: (input) =>
		input.query?.trim()
			? `Listed organizations: "${input.query.trim()}"`
			: "Listed organizations",
	async run(input, { caller }) {
		const rows = await caller.organizations.all();
		const needle = input.query?.trim().toLowerCase();
		const matched = needle
			? rows.filter(
					(r) =>
						r.name.toLowerCase().includes(needle) ||
						r.domain?.toLowerCase().includes(needle),
				)
			: rows;
		return {
			summary: plural(matched.length, "organization"),
			content: {
				total: matched.length,
				organizations: matched.slice(0, LIST_CAP).map((r) => ({
					id: r.id,
					name: r.name,
					domain: r.domain,
					contacts: r.contacts,
					notes: r.notes,
				})),
			},
		};
	},
});

export const getOrganization = define({
	name: "get_organization",
	description: "One organization and everybody filed under it.",
	schema: z.object({
		id: z.uuid().optional(),
		name: z.string().optional(),
	}),
	label: (input) => `Looked up ${input.name?.trim() || "an organization"}`,
	async run(input, { caller }) {
		let id = input.id;
		if (!id && input.name) {
			const needle = input.name.trim().toLowerCase();
			const rows = await caller.organizations.all();
			id = rows.find((r) => r.name.toLowerCase() === needle)?.id;
			if (!id) {
				return {
					summary: "no match",
					content: { error: `No organization named ${input.name}.` },
				};
			}
		}
		if (!id)
			return { summary: "no id", content: { error: "Give an id or a name." } };

		const { organization, members } = await caller.organizations.byId({ id });
		return {
			summary: organization.name,
			content: {
				id: organization.id,
				name: organization.name,
				domain: organization.domain,
				notes: organization.notes,
				members: members.map((m) => ({
					id: m.contactId,
					name: m.name,
					email: m.email,
					status: m.status,
					title: m.title,
					startOn: m.startOn,
					endOn: m.endOn,
					phase: m.phase,
				})),
			},
		};
	},
});

export const listPosts = define({
	name: "list_posts",
	description:
		"Everything written, newest edit first: blog posts and letters, draft and published. A letter also reports how many people got a link and how many of them opened it (automated scanners excluded).",
	schema: z.object({}),
	label: () => "Listed posts",
	async run(_input, { caller }) {
		const rows = await caller.posts.list();
		return {
			summary: plural(rows.length, "post"),
			content: rows.map((r) => ({
				id: r.id,
				slug: r.slug,
				title: r.name,
				kind: r.kind,
				status: r.status,
				visibility: r.visibility,
				publishedOn: day(r.publishedAt),
				sentOn: day(r.sentAt),
				recipients: r.recipients,
				opened: r.opened,
			})),
		};
	},
});

export const getPost = define({
	name: "get_post",
	description:
		"One post with every recipient: who was sent a link, whether it is revoked, how many times they opened it and when they first did.",
	schema: z.object({ id: z.uuid() }),
	label: () => "Opened a post",
	async run(input, { caller }) {
		const { post, recipients } = await caller.posts.byId({ id: input.id });
		return {
			summary: post.name,
			content: {
				id: post.id,
				slug: post.slug,
				title: post.name,
				kind: post.kind,
				status: post.status,
				publishedOn: day(post.publishedAt),
				recipients: recipients.map((r) => ({
					linkId: r.id,
					contactId: r.contactId,
					name: r.contactName,
					email: r.contactEmail,
					clicks: r.clicks,
					firstOpenedOn: day(r.firstClickAt),
					revoked: r.revokedAt !== null,
				})),
			},
		};
	},
});

export const listAccess = define({
	name: "list_access",
	description:
		"Who can sign in to this admin: every invited address, its role (owner, admin, member or viewer), whether it is revoked, and whether that person has ever signed in.",
	schema: z.object({}),
	label: () => "Listed who can sign in",
	async run(_input, { caller }) {
		const rows = await caller.access.list();
		return {
			summary: plural(rows.length, "address"),
			content: rows.map((r) => ({
				id: r.id,
				email: r.email,
				name: r.name,
				role: r.role,
				invitedOn: day(r.createdAt),
				revoked: r.revokedAt !== null,
				hasSignedIn: r.signedInAt !== null,
				isYou: r.isYou,
			})),
		};
	},
});

export const getStats = define({
	name: "get_stats",
	description:
		"The numbers at a glance: contacts by status, the biggest organizations, the most-used tags, how many people were added recently, and open rates per letter. Start here for any 'how are we doing' question.",
	schema: z.object({}),
	label: () => "Gathered the numbers",
	async run(_input, { caller }) {
		const [contacts, organizations, posts] = await Promise.all([
			caller.contacts.all(),
			caller.organizations.all(),
			caller.posts.list(),
		]);

		const byStatus = Object.fromEntries(
			CONTACT_STATUSES.map((s) => [s, 0]),
		) as Record<(typeof CONTACT_STATUSES)[number], number>;
		const tags = new Map<string, number>();
		const now = Date.now();
		let last7 = 0;
		let last30 = 0;

		for (const c of contacts) {
			byStatus[c.status] += 1;
			for (const t of c.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
			const age = now - new Date(c.createdAt).getTime();
			if (age < 7 * 86_400_000) last7 += 1;
			if (age < 30 * 86_400_000) last30 += 1;
		}

		return {
			summary: `${plural(contacts.length, "contact")}, ${plural(organizations.length, "organization")}`,
			content: {
				contacts: {
					total: contacts.length,
					byStatus: Object.fromEntries(
						CONTACT_STATUSES.map((s) => [STATUS_LABEL[s], byStatus[s]]),
					),
					addedLast7Days: last7,
					addedLast30Days: last30,
					withoutOrganization: contacts.filter((c) => !c.organizationId).length,
				},
				organizations: {
					total: organizations.length,
					largest: [...organizations]
						.sort((a, b) => b.contacts - a.contacts)
						.slice(0, 15)
						.map((o) => ({ id: o.id, name: o.name, contacts: o.contacts })),
				},
				tags: [...tags.entries()]
					.sort((a, b) => b[1] - a[1])
					.slice(0, 25)
					.map(([tag, count]) => ({ tag, count })),
				letters: posts
					.filter((p) => p.kind === "letter")
					.map((p) => ({
						id: p.id,
						title: p.name,
						sentOn: day(p.sentAt),
						recipients: p.recipients,
						opened: p.opened,
						openRate: p.recipients
							? Math.round((p.opened / p.recipients) * 100) / 100
							: null,
					})),
			},
		};
	},
});

export const searchRecords = define({
	name: "search_records",
	description:
		"The admin's own search: a literal match on names, emails and titles first, then a semantic match, across people, organizations and writing. Use it when you have a fragment or a description rather than an exact name.",
	schema: z.object({
		query: z.string().min(1).max(200),
		limit: z.number().int().min(1).max(30).optional().default(10),
	}),
	label: (input) => `Searched "${input.query}"`,
	async run(input) {
		const result = await search(input.query, input.limit);
		return {
			summary: plural(result.hits.length, "hit"),
			content: {
				semantic: result.semantic,
				hits: result.hits.map((h) => ({
					kind: h.kind,
					id: h.id,
					title: h.title,
					subtitle: h.subtitle,
					status: h.kind === "contact" ? h.status : null,
					match: h.match,
					similarity: h.similarity,
				})),
			},
		};
	},
});

export const parseContactList = define({
	name: "parse_contact_list",
	description:
		"Reads a pasted block of people, one per line, in the shapes people copy out of spreadsheets and mail clients ('jane@x.com', 'Jane Doe <jane@x.com>', 'Jane Doe, jane@x.com'). Says which addresses are already on the list (including as alternate addresses), which organization each new one would be filed under by its domain, and which lines could not be read. Always call this before proposing to add a pasted list.",
	schema: z.object({ text: z.string().min(1).max(200_000) }),
	label: () => "Read the pasted list",
	async run(input, { ctx }) {
		const { rows: planned, invalid } = await planPaste(ctx.db, input.text);
		const rows = planned.map((r) => ({
			name: r.name,
			email: r.email,
			existingContactId: r.owner?.id ?? null,
			existingName: r.owner?.name ?? null,
			suggestedOrganization: r.organization,
		}));
		const fresh = rows.filter((r) => !r.existingContactId).length;
		return {
			summary: `${plural(rows.length, "address")}, ${fresh} new`,
			content: {
				parsed: rows.length,
				new: fresh,
				alreadyOnList: rows.length - fresh,
				unreadable: invalid,
				rows,
			},
		};
	},
});

export const listTags = define({
	name: "list_tags",
	description:
		"Every tag that exists, with how many people carry it. Check this before tagging so an existing spelling is reused; a tag given to a contact that does not exist yet is created.",
	schema: z.object({}),
	label: () => "Listed tags",
	async run(_input, { caller }) {
		const rows = await caller.tags.list();
		return {
			summary: plural(rows.length, "tag"),
			content: rows.map((t) => ({ id: t.id, name: t.name, people: t.count })),
		};
	},
});

export const READ_TOOLS = [
	getStats,
	listContacts,
	getContact,
	listOrganizations,
	getOrganization,
	listPosts,
	getPost,
	listAccess,
	listTags,
	searchRecords,
	parseContactList,
];

export type ReadToolName = (typeof READ_TOOLS)[number]["name"];
