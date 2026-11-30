import type {
	ApplyResult,
	Operation,
	OperationResult,
} from "@/lib/ai-operations";
import { organizationKey } from "@/lib/organization-key";
import { KIND_OF_ENTRY, type OrganizationKind } from "@/lib/organization-kind";
import { TRPCError } from "@trpc/server";
import type { ToolContext } from "./read-tools";

export async function applyOperations(
	operations: Operation[],
	tc: ToolContext,
): Promise<ApplyResult> {
	const { caller } = tc;
	const results: OperationResult[] = [];

	const organizationIds = new Map<string, string>();
	async function organizationId(
		ref: { id: string } | { name: string } | null | undefined,
		kind: OrganizationKind = "company",
	): Promise<string | null | undefined> {
		if (ref === undefined) return undefined;
		if (ref === null) return null;
		if ("id" in ref) return ref.id;
		const key = `${kind}:${organizationKey(ref.name)}`;
		const known = organizationIds.get(key);
		if (known) return known;
		const { id } = await caller.organizations.resolve({
			name: ref.name.trim(),
			kind,
		});
		organizationIds.set(key, id);
		return id;
	}

	for (const [index, operation] of operations.entries()) {
		try {
			results.push({ index, ...(await run(operation)) });
		} catch (err) {
			results.push({
				index,
				ok: false,
				message:
					err instanceof TRPCError
						? err.message
						: "Something went wrong applying this one.",
			});
			if (!(err instanceof TRPCError)) console.error("[ai.apply]", err);
		}
	}

	async function run(
		operation: Operation,
	): Promise<Omit<OperationResult, "index">> {
		switch (operation.op) {
			case "create_contact": {
				const {
					op: _op,
					organization,
					title,
					university,
					...fields
				} = operation;
				const org = (await organizationId(organization)) ?? null;
				const row = await caller.contacts.create({
					...fields,
					experiences: [
						...(org || title
							? [{ kind: "work" as const, organizationId: org, title }]
							: []),
						...(university
							? [{ kind: "education" as const, name: university }]
							: []),
					],
				});
				return {
					ok: true,
					message: `Added ${row.name || row.email || "a contact"}`,
					id: row.id,
				};
			}

			case "update_contact": {
				const { id, op: _op, ...fields } = operation;
				const row = await caller.contacts.update({ id, ...fields });
				return {
					ok: true,
					message: `Updated ${row.name || row.email || "the contact"}`,
					id,
				};
			}

			case "add_experience": {
				const { contactId, kind, organization, title, startOn, endOn } =
					operation;
				const org = await organizationId(organization, KIND_OF_ENTRY[kind]);
				const row = await caller.experiences.add({
					contactId,
					entry: { kind, organizationId: org, title, startOn, endOn },
				});
				return { ok: true, message: "Added", id: row.id };
			}

			case "remove_contact":
				await caller.contacts.remove({ id: operation.id });
				return { ok: true, message: "Removed", id: operation.id };

			case "log_interaction": {
				const row = await caller.interactions.create({
					contactId: operation.contactId,
					summary: operation.summary,
					topic: operation.topic ?? null,
					occurredAt: operation.occurredAt
						? new Date(`${operation.occurredAt}T12:00:00Z`)
						: undefined,
				});
				return { ok: true, message: "Logged", id: row.id };
			}

			case "create_organization": {
				const row = await caller.organizations.create({
					name: operation.name,
					domain: operation.domain ?? null,
					notes: operation.notes ?? null,
				});
				organizationIds.set(`company:${organizationKey(row.name)}`, row.id);
				return { ok: true, message: `Added ${row.name}`, id: row.id };
			}

			case "update_organization": {
				const { id, op: _op, ...fields } = operation;
				const row = await caller.organizations.update({ id, ...fields });
				return { ok: true, message: `Updated ${row.name}`, id };
			}

			case "remove_organization":
				await caller.organizations.remove({ id: operation.id });
				return { ok: true, message: "Removed", id: operation.id };

			case "mark_as_letter": {
				const row = await caller.posts.update({
					id: operation.id,
					kind: "letter",
				});
				return { ok: true, message: `${row.name} is a letter`, id: row.id };
			}

			case "unmark_as_letter": {
				const row = await caller.posts.update({
					id: operation.id,
					kind: "post",
				});
				return { ok: true, message: `${row.name} is a post`, id: row.id };
			}

			case "create_links": {
				const out = await caller.links.createForContacts({
					postId: operation.postId,
					target: { ids: operation.contactIds },
				});
				return {
					ok: true,
					message: `${out.created} new ${out.created === 1 ? "link" : "links"}${out.existing ? `, ${out.existing} already had one` : ""}`,
					id: operation.postId,
				};
			}

			case "revoke_link": {
				const out = await caller.links.revoke({ id: operation.id });
				return out.revoked
					? { ok: true, message: "Revoked", id: operation.id }
					: { ok: false, message: "That link was already revoked." };
			}

			case "invite": {
				const row = await caller.access.invite({
					email: operation.email,
					role: operation.role,
				});
				return { ok: true, message: `Invited ${row.email}`, id: row.id };
			}

			case "revoke_access":
				await caller.access.revoke({ id: operation.id });
				return { ok: true, message: "Revoked", id: operation.id };

			case "restore_access": {
				const row = await caller.access.restore({ id: operation.id });
				return { ok: true, message: `Restored ${row.email}`, id: row.id };
			}
		}
	}

	const applied = results.filter((r) => r.ok).length;
	return { results, applied, failed: results.length - applied };
}
