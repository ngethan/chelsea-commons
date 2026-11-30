import { contact, link, post } from "@/db/schema";
import {
	type EnrichedOperation,
	type Operation,
	type Proposal,
	contactValues,
	isDestructive,
	proposalInputSchema,
} from "@/lib/ai-operations";
import { linkedinProfile } from "@/lib/linkedin";
import { keyIndex, organizationKey } from "@/lib/organization-key";
import { KIND_OF_ENTRY, type OrganizationKind } from "@/lib/organization-kind";
import {
	holdsIdentity,
	ownersByAddress,
	ownersByLinkedin,
} from "@/server/contacts-by-address";
import { findTwins } from "@/server/duplicates";
import { eq } from "drizzle-orm";
import type { ToolContext } from "./read-tools";

export type ValidationOutcome =
	| { ok: true; proposal: Proposal }
	| { ok: false; errors: string[] };

class Lookups {
	constructor(
		private tc: ToolContext,
		readonly owners: Map<string, { id: string; name: string | null }>,
		readonly profiles: Map<string, { id: string; name: string | null }>,
		readonly twins: Map<Operation, Awaited<ReturnType<typeof findTwins>>>,
	) {}

	private contactsPromise?: ReturnType<
		ToolContext["caller"]["contacts"]["all"]
	>;
	contacts() {
		this.contactsPromise ??= this.tc.caller.contacts.all();
		return this.contactsPromise;
	}

	private organizationsPromise?: ReturnType<
		ToolContext["caller"]["organizations"]["all"]
	>;
	organizations() {
		this.organizationsPromise ??= this.tc.caller.organizations.all();
		return this.organizationsPromise;
	}

	async organizationByName(name: string, kind: OrganizationKind = "company") {
		const companies = (await this.organizations()).filter(
			(o) => o.kind === kind,
		);
		const id = keyIndex(companies).get(organizationKey(name));
		return companies.find((o) => o.id === id);
	}

	private postsPromise?: ReturnType<ToolContext["caller"]["posts"]["list"]>;
	posts() {
		this.postsPromise ??= this.tc.caller.posts.list();
		return this.postsPromise;
	}

	private rosterPromise?: ReturnType<ToolContext["caller"]["access"]["list"]>;
	roster() {
		this.rosterPromise ??= this.tc.caller.access.list();
		return this.rosterPromise;
	}
}

export async function validateProposal(
	id: string,
	rawInput: unknown,
	tc: ToolContext,
): Promise<ValidationOutcome> {
	const parsed = proposalInputSchema.safeParse(rawInput);
	if (!parsed.success) {
		return {
			ok: false,
			errors: parsed.error.issues.map(
				(issue) => `${issue.path.join(".") || "input"}: ${issue.message}`,
			),
		};
	}

	const { summary, operations } = parsed.data;
	const addresses = operations.flatMap((o) =>
		(o.op === "create_contact" || o.op === "update_contact") && o.email
			? [o.email]
			: [],
	);
	const profiles = operations.flatMap((o) =>
		(o.op === "create_contact" || o.op === "update_contact") && o.linkedinUrl
			? [o.linkedinUrl]
			: [],
	);
	const creates = operations.filter((o) => o.op === "create_contact");
	const [holders, twins] = await Promise.all([
		addresses.length || profiles.length
			? tc.ctx.db
					.select({
						id: contact.id,
						name: contact.name,
						email: contact.email,
						alternateEmails: contact.alternateEmails,
						linkedinUrl: contact.linkedinUrl,
						createdAt: contact.createdAt,
					})
					.from(contact)
					.where(holdsIdentity({ addresses, linkedin: profiles }))
			: [],
		Promise.all(
			creates.map((o) =>
				findTwins(tc.ctx.db, {
					name: o.name ?? undefined,
					email: o.email ?? undefined,
					linkedinUrl: o.linkedinUrl ?? undefined,
				}),
			),
		),
	]);
	const lookups = new Lookups(
		tc,
		ownersByAddress(holders),
		ownersByLinkedin(holders),
		new Map(creates.map((o, i) => [o, twins[i]])),
	);
	const errors: string[] = [];
	const cards: EnrichedOperation[] = [];
	const introducedEmails = new Set<string>();
	const introducedOrganizations = new Set<string>();

	for (const [index, operation] of operations.entries()) {
		const fail = (message: string) =>
			errors.push(`operation ${index + 1} (${operation.op}): ${message}`);
		try {
			const enriched = await enrich(operation, {
				lookups,
				tc,
				introducedEmails,
				introducedOrganizations,
			});
			if (typeof enriched === "string") fail(enriched);
			else cards.push(enriched);
		} catch (err) {
			fail(err instanceof Error ? err.message : String(err));
		}
	}

	if (errors.length) return { ok: false, errors };

	return {
		ok: true,
		proposal: {
			id,
			summary,
			operations: cards,
			destructive: cards.some((o) => isDestructive(o.operation)),
		},
	};
}

type EnrichContext = {
	lookups: Lookups;
	tc: ToolContext;
	introducedEmails: Set<string>;
	introducedOrganizations: Set<string>;
};

async function resolveOrganization(
	ref: { id: string } | { name: string } | null | undefined,
	{ lookups, introducedOrganizations }: EnrichContext,
	kind: OrganizationKind = "company",
): Promise<
	| { organization: { id: string; name: string } | null; warnings: string[] }
	| string
> {
	if (!ref) return { organization: null, warnings: [] };
	if ("id" in ref) {
		const found = (await lookups.organizations()).find((o) => o.id === ref.id);
		if (!found) return `no organization has the id ${ref.id}`;
		return { organization: { id: found.id, name: found.name }, warnings: [] };
	}
	const found = await lookups.organizationByName(ref.name, kind);
	if (found)
		return { organization: { id: found.id, name: found.name }, warnings: [] };
	if (introducedOrganizations.has(organizationKey(ref.name)))
		return { organization: null, warnings: [] };
	return {
		organization: null,
		warnings: [`Creates the organization "${ref.name}"`],
	};
}

async function enrich(
	operation: Operation,
	ec: EnrichContext,
): Promise<EnrichedOperation | string> {
	const { lookups, tc } = ec;

	switch (operation.op) {
		case "create_contact": {
			const warnings: string[] = [];
			const email = operation.email;
			if (email) {
				if (ec.introducedEmails.has(email))
					return `${email} appears twice in this proposal`;
				const existing = lookups.owners.get(email);
				if (existing)
					return `${email} is already on the list (id ${existing.id}, ${existing.name ?? "no name"}); use update_contact if something about them should change`;
				ec.introducedEmails.add(email);
			}
			const profile = linkedinProfile(operation.linkedinUrl);
			const holder = profile ? lookups.profiles.get(profile) : undefined;
			if (holder)
				return `${profile} is already on the list (id ${holder.id}, ${holder.name ?? "no name"}); use update_contact if something about them should change`;
			const [twin] = lookups.twins.get(operation) ?? [];
			if (twin)
				warnings.push(
					`${twin.name ?? twin.email} (${twin.email ?? "no email"}) may be the same person; this adds a second`,
				);
			const org = await resolveOrganization(operation.organization, ec);
			if (typeof org === "string") return org;
			warnings.push(...org.warnings);
			return {
				operation,
				label: operation.name || email || "Unnamed",
				before: null,
				organization: org.organization,
				warnings,
			};
		}

		case "log_interaction": {
			const row = (await lookups.contacts()).find(
				(r) => r.id === operation.contactId,
			);
			if (!row) return `no live contact has the id ${operation.contactId}`;
			return {
				operation,
				label: row.name || row.email || "Unnamed",
				before: null,
				warnings: [],
			};
		}

		case "update_contact": {
			const rows = await lookups.contacts();
			const row = rows.find((r) => r.id === operation.id);
			if (!row) return `no contact has the id ${operation.id}`;
			const warnings: string[] = [];
			if (operation.email) {
				const taken = lookups.owners.get(operation.email);
				if (taken && taken.id !== row.id)
					return `${operation.email} already belongs to ${taken.name ?? operation.email} (id ${taken.id})`;
			}
			if (
				(operation.name === null ||
					(operation.name === undefined && !row.name)) &&
				(operation.email === null ||
					(operation.email === undefined && !row.email))
			)
				return "a contact needs a name or an email";
			if (operation.tags) {
				const same =
					operation.tags.length === row.tags.length &&
					operation.tags.every((t) => row.tags.includes(t));
				if (same) warnings.push("Tags are already exactly this");
			}
			const full = await tc.caller.contacts.byId({ id: row.id });
			return {
				operation,
				label: row.name || row.email || "Unnamed",
				before: contactValues(full.contact),
				warnings,
			};
		}

		case "add_experience": {
			const row = (await lookups.contacts()).find(
				(r) => r.id === operation.contactId,
			);
			if (!row) return `no live contact has the id ${operation.contactId}`;
			const org = await resolveOrganization(
				operation.organization,
				ec,
				KIND_OF_ENTRY[operation.kind],
			);
			if (typeof org === "string") return org;
			return {
				operation,
				label: row.name || row.email || "Unnamed",
				before: null,
				organization: org.organization,
				warnings: org.warnings,
			};
		}

		case "remove_contact": {
			const row = (await lookups.contacts()).find((r) => r.id === operation.id);
			if (!row) return `no live contact has the id ${operation.id}`;
			return {
				operation,
				label: row.name || row.email || "Unnamed",
				before: {
					name: row.name,
					email: row.email,
					status: row.status,
					organization: row.organizationName,
				},
				warnings: [],
			};
		}

		case "create_organization": {
			const key = organizationKey(operation.name);
			if (ec.introducedOrganizations.has(key))
				return `"${operation.name}" appears twice in this proposal`;
			const existing = await lookups.organizationByName(operation.name);
			if (existing)
				return `an organization named "${existing.name}" already exists (id ${existing.id})`;
			ec.introducedOrganizations.add(key);
			return { operation, label: operation.name, before: null, warnings: [] };
		}

		case "update_organization": {
			const row = (await lookups.organizations()).find(
				(o) => o.id === operation.id,
			);
			if (!row) return `no organization has the id ${operation.id}`;
			if (
				operation.name &&
				organizationKey(operation.name) !== organizationKey(row.name)
			) {
				const clash = await lookups.organizationByName(operation.name);
				if (clash) return `"${clash.name}" already exists (id ${clash.id})`;
			}
			return {
				operation,
				label: row.name,
				before: { name: row.name, domain: row.domain, notes: row.notes },
				warnings: [],
			};
		}

		case "remove_organization": {
			const row = (await lookups.organizations()).find(
				(o) => o.id === operation.id,
			);
			if (!row) return `no organization has the id ${operation.id}`;
			return {
				operation,
				label: row.name,
				before: { name: row.name, domain: row.domain, contacts: row.contacts },
				warnings: row.contacts
					? [
							`${row.contacts} ${row.contacts === 1 ? "person stays" : "people stay"} on the list with no organization`,
						]
					: [],
			};
		}

		case "mark_as_letter": {
			const row = (await lookups.posts()).find((p) => p.id === operation.id);
			if (!row) return `no post has the id ${operation.id}`;
			if (row.kind === "letter") return `"${row.name}" is already a letter`;
			return {
				operation,
				label: row.name,
				before: { kind: row.kind },
				warnings:
					row.status !== "published"
						? ["It is still a draft, so a link to it will not resolve yet"]
						: [],
			};
		}

		case "unmark_as_letter": {
			const row = (await lookups.posts()).find((p) => p.id === operation.id);
			if (!row) return `no post has the id ${operation.id}`;
			if (row.kind !== "letter") return `"${row.name}" is not a letter`;
			if (row.recipients > 0)
				return `"${row.name}" has ${row.recipients} links out; revoke them first, or leave it`;
			return {
				operation,
				label: row.name,
				before: { kind: row.kind },
				warnings: [],
			};
		}

		case "create_links": {
			const target = (await lookups.posts()).find(
				(p) => p.id === operation.postId,
			);
			if (!target) return `no post has the id ${operation.postId}`;
			const rows = await lookups.contacts();
			const missing = operation.contactIds.filter(
				(id) => !rows.some((r) => r.id === id),
			);
			if (missing.length)
				return `no live contact has the id ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` and ${missing.length - 3} more` : ""}`;
			const { recipients } = await tc.caller.posts.byId({
				id: operation.postId,
			});
			const already = operation.contactIds.filter((id) =>
				recipients.some((r) => r.contactId === id),
			).length;
			return {
				operation,
				label: target.name,
				before: null,
				warnings: already
					? [`${already} of them already have a link and keep it`]
					: [],
			};
		}

		case "revoke_link": {
			const [row] = await tc.ctx.db
				.select({
					id: link.id,
					revokedAt: link.revokedAt,
					contactName: contact.name,
					contactEmail: contact.email,
					postName: post.name,
				})
				.from(link)
				.innerJoin(contact, eq(contact.id, link.contactId))
				.innerJoin(post, eq(post.id, link.postId))
				.where(eq(link.id, operation.id))
				.limit(1);
			if (!row) return `no link has the id ${operation.id}`;
			if (row.revokedAt) return "that link is already revoked";
			return {
				operation,
				label: `${row.contactName || row.contactEmail}, ${row.postName}`,
				before: {
					contact: row.contactName || row.contactEmail,
					post: row.postName,
				},
				warnings: [],
			};
		}

		case "invite": {
			const email = operation.email.toLowerCase();
			const rows = await lookups.roster();
			const live = rows.find(
				(r) => r.email.toLowerCase() === email && !r.revokedAt,
			);
			if (live) return `${email} can already sign in`;
			const revoked = rows.find((r) => r.email.toLowerCase() === email);
			return {
				operation,
				label: operation.role ? `${email}, ${operation.role}` : email,
				before: null,
				warnings: revoked ? ["Was revoked before; this lets them back in"] : [],
			};
		}

		case "revoke_access": {
			const row = (await lookups.roster()).find((r) => r.id === operation.id);
			if (!row) return `no invite has the id ${operation.id}`;
			if (row.revokedAt) return `${row.email} is already revoked`;
			if (row.isYou)
				return "that is your own account; somebody else has to remove you";
			return {
				operation,
				label: row.email,
				before: { email: row.email, name: row.name },
				warnings: row.signedInAt ? ["Ends their current session too"] : [],
			};
		}

		case "restore_access": {
			const row = (await lookups.roster()).find((r) => r.id === operation.id);
			if (!row) return `no invite has the id ${operation.id}`;
			if (!row.revokedAt) return `${row.email} is not revoked`;
			return {
				operation,
				label: row.email,
				before: { email: row.email },
				warnings: [],
			};
		}
	}
}
