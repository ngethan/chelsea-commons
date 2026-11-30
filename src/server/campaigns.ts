import type { Db } from "@/db";
import {
	application,
	campaign,
	campaignBatch,
	campaignRecipient,
	contact,
} from "@/db/schema";
import {
	type Exclusion,
	RECIPIENT_STATUSES,
	type RecipientFilter,
	type RecipientStatus,
	filterIsEmpty,
	renderCampaign,
} from "@/lib/campaign";
import {
	CAMPAIGN_FROM,
	type Outgoing,
	RESEND_BATCH_LIMIT,
	type ResendOutcome,
	resendPost,
} from "@/server/resend";
import { unsubscribeUrl } from "@/server/unsubscribe";
import { type SQL, and, eq, inArray, isNull, sql } from "drizzle-orm";

const LEASE = sql`interval '60 seconds'`;
const KEY_LIFETIME = sql`interval '23 hours'`;

const batchKey = (id: string) => `campaign-batch/${id}`;

const uuids = (ids: string[]) => sql`${`{${ids.join(",")}}`}::uuid[]`;

const ADDRESS = "^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$";

const lowered = (values: string[]) =>
	sql.join(
		values.map((v) => sql`${v.toLowerCase()}`),
		sql`, `,
	);

function matching(filter: RecipientFilter): SQL {
	if (filterIsEmpty(filter)) return sql`false`;
	const byApplication =
		filter.programs.length || filter.cycles.length || filter.stages.length;
	return and(
		isNull(contact.deletedAt),
		filter.segments.length
			? inArray(contact.segment, filter.segments)
			: undefined,
		filter.tags.length
			? sql`exists (select 1 from unnest(${contact.tags}) as t(name) where lower(t.name) in (${lowered(filter.tags)}))`
			: undefined,
		byApplication
			? sql`exists (select 1 from ${application} where ${and(
					eq(application.contactId, contact.id),
					filter.programs.length
						? inArray(application.program, filter.programs)
						: undefined,
					filter.cycles.length
						? inArray(application.cycle, filter.cycles)
						: undefined,
					filter.stages.length
						? inArray(application.stage, filter.stages)
						: undefined,
				)})`
			: undefined,
	) as SQL;
}

const bouncedHere = and(
	eq(campaignRecipient.contactId, contact.id),
	eq(campaignRecipient.status, "bounced"),
	sql`lower(${campaignRecipient.email}) = lower(trim(${contact.email}))`,
);

const exclusion = (bounced: SQL) => sql<Exclusion | null>`case
	when nullif(trim(${contact.email}), '') is null then 'no_address'
	when trim(${contact.email}) !~* ${ADDRESS} then 'invalid_address'
	when ${contact.unsubscribedAt} is not null then 'unsubscribed'
	when ${bounced} then 'bounced'
end`;

export async function previewRecipients(db: Db, filter: RecipientFilter) {
	const rows = await db
		.select({
			id: contact.id,
			name: contact.name,
			email: contact.email,
			reason: exclusion(sql`bool_or(${campaignRecipient.id} is not null)`),
		})
		.from(contact)
		.leftJoin(campaignRecipient, bouncedHere)
		.where(matching(filter))
		.groupBy(contact.id)
		.orderBy(sql`lower(coalesce(${contact.name}, ${contact.email}))`);

	return {
		eligible: rows.filter((row) => !row.reason).length,
		excluded: rows.filter(
			(row): row is typeof row & { reason: Exclusion } => !!row.reason,
		),
	};
}

export async function queueRecipients(
	db: Db,
	campaignId: string,
	filter: RecipientFilter,
) {
	const bounced = sql`exists (select 1 from ${campaignRecipient} where ${bouncedHere})`;
	const eligible = and(matching(filter), sql`${exclusion(bounced)} is null`);
	const result = await db.execute<{ queued: number }>(sql`
		with flipped as (
			update ${campaign}
			set status = 'sending', updated_at = now()
			where ${campaign.id} = ${campaignId}
				and ${campaign.status} = 'draft'
				and ${campaign.filter} = ${JSON.stringify(filter)}::jsonb
				and trim(${campaign.subject}) <> ''
				and trim(${campaign.body}) <> ''
				and exists (select 1 from ${contact} where ${eligible})
			returning ${campaign.id}
		), queued as (
			insert into ${campaignRecipient} (campaign_id, contact_id, email)
			select flipped.id, ${contact.id}, trim(${contact.email})
			from flipped, ${contact}
			where ${eligible}
			on conflict (campaign_id, contact_id) do nothing
			returning 1
		)
		select count(*)::int as queued from queued
	`);
	return result.rows[0]?.queued ?? 0;
}

type Batch = {
	id: string;
	payload: Outgoing[];
	recipient_ids: string[];
	attempts: number;
};

const returningBatch = sql`returning id, payload, recipient_ids::text[], attempts`;

async function leaseOpen(db: Db, campaignId: string) {
	const result = await db.execute<Batch>(sql`
		update ${campaignBatch}
		set attempted_at = now(), attempts = attempts + 1
		where id = (
			select id from ${campaignBatch}
			where campaign_id = ${campaignId} and settled_at is null
				and (attempted_at is null or attempted_at < now() - ${LEASE})
			order by created_at
			limit 1
			for update skip locked
		)
		${returningBatch}
	`);
	return result.rows[0] ?? null;
}

async function claimQueued(
	db: Db,
	c: { id: string; subject: string; body: string },
	opts: SendOptions,
) {
	const candidates = await db.execute<{
		id: string;
		contact_id: string;
		email: string;
		name: string | null;
		unsubscribe_token: string;
	}>(sql`
		select r.id, r.contact_id, r.email, c.name, c.unsubscribe_token
		from ${campaignRecipient} r join ${contact} c on c.id = r.contact_id
		where r.campaign_id = ${c.id} and r.status = 'queued'
		order by r.created_at, r.id
		limit ${RESEND_BATCH_LIMIT}
	`);
	if (candidates.rows.length === 0) return null;

	const picked = candidates.rows.map((row) => ({
		id: row.id,
		email: outgoing(
			c,
			{
				email: row.email,
				name: row.name,
				unsubscribeToken: row.unsubscribe_token,
			},
			opts,
		),
	}));
	const id = crypto.randomUUID();
	const result = await db.execute<Batch>(sql`
		with picked as (
			select (p->>'id')::uuid as id, p->'email' as email, n
			from jsonb_array_elements(${JSON.stringify(picked)}::jsonb)
				with ordinality as t(p, n)
		), claimed as (
			update ${campaignRecipient} r
			set status = 'sending', batch_id = ${id}, error = null
			where r.id in (
				select q.id from ${campaignRecipient} q
				join ${contact} c on c.id = q.contact_id
				where q.id in (select id from picked) and q.status = 'queued'
					and c.unsubscribed_at is null and c.deleted_at is null
				for update of q skip locked
			)
			returning r.id
		)
		insert into ${campaignBatch}
			(id, campaign_id, payload, recipient_ids, attempts, attempted_at)
		select ${id}, ${c.id}, jsonb_agg(p.email order by p.n),
			array_agg(p.id order by p.n), 1, now()
		from picked p join claimed using (id)
		having count(*) > 0
		${returningBatch}
	`);
	return result.rows[0] ?? null;
}

export type Progress = {
	counts: Record<RecipientStatus, number>;
	claimed: number;
	done: boolean;
	stop: string | null;
};

export async function recipientCounts(db: Db, campaignId: string) {
	const rows = await db
		.select({
			status: campaignRecipient.status,
			n: sql<number>`count(*)::int`,
		})
		.from(campaignRecipient)
		.where(eq(campaignRecipient.campaignId, campaignId))
		.groupBy(campaignRecipient.status);
	const counts = Object.fromEntries(
		RECIPIENT_STATUSES.map((s) => [s, 0]),
	) as Record<RecipientStatus, number>;
	for (const row of rows) counts[row.status] = row.n;
	return counts;
}

export type SendOptions = {
	send?: typeof resendPost;
	postalAddress?: string | null;
	unsubscribe?: (token: string) => string;
};

export function outgoing(
	c: { subject: string; body: string },
	to: { email: string; name: string | null; unsubscribeToken: string },
	opts: Pick<SendOptions, "postalAddress" | "unsubscribe"> = {},
): Outgoing {
	const link = (opts.unsubscribe ?? unsubscribeUrl)(to.unsubscribeToken);
	return {
		from: CAMPAIGN_FROM,
		to: [to.email],
		...renderCampaign({
			subject: c.subject,
			body: c.body,
			name: to.name,
			unsubscribeUrl: link,
			postalAddress: opts.postalAddress,
		}),
		headers: {
			"List-Unsubscribe": `<${link}>`,
			"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
		},
	};
}

export async function sendNextBatch(
	db: Db,
	campaignId: string,
	opts: SendOptions = {},
): Promise<Progress> {
	const send = opts.send ?? resendPost;
	const [c] = await db
		.select()
		.from(campaign)
		.where(eq(campaign.id, campaignId))
		.limit(1);
	if (!c || c.status === "draft") {
		throw new Error("That campaign has not been sent.");
	}

	await db.execute(sql`
		update ${campaignRecipient} r
		set status = 'skipped',
			error = case when c.deleted_at is not null then 'Deleted' else 'Unsubscribed' end
		from ${contact} c
		where r.contact_id = c.id and r.campaign_id = ${campaignId}
			and r.status = 'queued'
			and (c.unsubscribed_at is not null or c.deleted_at is not null)
	`);

	await db.execute(sql`
		with expired as (
			update ${campaignBatch}
			set settled_at = now(), error = 'Its key expired before an answer came.'
			where campaign_id = ${campaignId} and settled_at is null
				and attempts > 0 and created_at < now() - ${KEY_LIFETIME}
				and (attempted_at is null or attempted_at < now() - ${LEASE})
			returning id
		)
		update ${campaignRecipient}
		set status = 'failed',
			error = 'Not known whether this went out, so it was not sent again.'
		where batch_id in (select id from expired) and status = 'sending'
	`);

	const batch =
		(await leaseOpen(db, campaignId)) ?? (await claimQueued(db, c, opts));
	let stop: string | null = null;
	if (batch) {
		const outcome = await send(
			"/emails/batch",
			batch.payload,
			batchKey(batch.id),
		);
		stop = await settle(db, batch, outcome);
	}

	const counts = await recipientCounts(db, campaignId);
	const done = counts.queued === 0 && counts.sending === 0;
	if (done) {
		await db
			.update(campaign)
			.set({ status: "sent", sentAt: new Date(), updatedAt: new Date() })
			.where(and(eq(campaign.id, campaignId), eq(campaign.status, "sending")));
	}
	return {
		counts,
		claimed: batch?.recipient_ids.length ?? 0,
		done,
		stop,
	};
}

async function settle(
	db: Db,
	batch: Batch,
	outcome: ResendOutcome,
): Promise<string | null> {
	const open = sql`id = ${batch.id} and settled_at is null`;
	const close = (error: string | null, set: SQL) =>
		db.execute(sql`
			with closed as (
				update ${campaignBatch} set settled_at = now(), error = ${error}
				where ${open}
				returning id
			)
			update ${campaignRecipient} set ${set}
			where batch_id in (select id from closed) and status = 'sending'
		`);

	if (outcome.ok) {
		if (outcome.ids.length !== batch.recipient_ids.length) {
			return "Resend's answer did not match the batch. Resume to try again.";
		}
		const values = sql.join(
			batch.recipient_ids.map((id, i) => sql`(${id}::uuid, ${outcome.ids[i]})`),
			sql`, `,
		);
		await db.execute(sql`
			with closed as (
				update ${campaignBatch} set settled_at = now(), error = null
				where ${open}
			)
			update ${campaignRecipient} r
			set status = 'sent', resend_id = v.rid, sent_at = now(), error = null
			from (values ${values}) as v(id, rid)
			where r.id = v.id and r.batch_id = ${batch.id} and r.status = 'sending'
		`);
		return null;
	}

	switch (outcome.kind) {
		case "invalid": {
			if (batch.recipient_ids.length === 1) {
				await close(
					outcome.message,
					sql`status = 'failed', error = ${outcome.message}`,
				);
				return null;
			}
			const half = Math.ceil(batch.recipient_ids.length / 2);
			const part = (from: number, to?: number) =>
				sql`(${JSON.stringify(batch.payload.slice(from, to))}::jsonb, ${uuids(
					batch.recipient_ids.slice(from, to),
				)})`;
			await db.execute(sql`
				with parent as (
					update ${campaignBatch} set settled_at = now(), error = ${outcome.message}
					where ${open}
					returning campaign_id
				), halves as (
					insert into ${campaignBatch} (campaign_id, payload, recipient_ids)
					select parent.campaign_id, h.payload, h.ids
					from parent, (values ${part(0, half)}, ${part(half)}) as h(payload, ids)
					returning id, recipient_ids
				)
				update ${campaignRecipient} r set batch_id = halves.id
				from halves
				where r.id = any(halves.recipient_ids) and r.batch_id = ${batch.id}
			`);
			return null;
		}
		case "reused":
			await close(
				"Resend has this key with another payload.",
				sql`status = 'failed', error = 'This batch may already have gone out, so it was not sent again.'`,
			);
			return null;
		case "busy":
			return null;
		case "limited":
		case "refused":
			if (batch.attempts === 1) {
				await close(outcome.message, sql`status = 'queued', batch_id = null`);
			} else {
				await db.execute(sql`
					update ${campaignBatch} set attempted_at = null, error = ${outcome.message}
					where ${open}
				`);
			}
			return outcome.message;
		case "unreachable":
			return `${outcome.message} Resume to try again; nobody gets it twice.`;
	}
}
