import type { Answer, ApplicationStage } from "@/lib/application";
import type {
	CampaignStatus,
	RecipientFilter,
	RecipientStatus,
} from "@/lib/campaign";
import type { ExperienceKind } from "@/lib/experience";
import type { LinkedInOutcome, TregResponse } from "@/lib/linkedin-profile";
import type { LogoStyle, OrganizationKind } from "@/lib/organization-kind";
import type { PostDoc } from "@/lib/post-doc";
import type { PostKind, PostStatus, PostVisibility } from "@/lib/post-state";
import type { Role } from "@/lib/roles";
import type { Segment } from "@/lib/segment";
import type { ContactStatus } from "@/lib/status";
import type { Outgoing } from "@/server/resend";
import { relations, sql } from "drizzle-orm";
import {
	bigserial,
	boolean,
	check,
	date,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	vector,
} from "drizzle-orm/pg-core";

export const EMBEDDING_DIMENSIONS = 1536;
const embeddingColumns = {
	embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
	embeddingText: text("embedding_text"),
};

export const user = pgTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: boolean("email_verified").notNull().default(false),
	image: text("image"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const session = pgTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		token: text("token").notNull().unique(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
	},
	(t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: timestamp("access_token_expires_at", {
			withTimezone: true,
		}),
		refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
			withTimezone: true,
		}),
		scope: text("scope"),
		password: text("password"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const invitedUser = pgTable(
	"invited_user",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		email: text("email").notNull(),
		invitedBy: text("invited_by").references(() => user.id, {
			onDelete: "set null",
		}),
		role: text("role").$type<Role>().notNull().default("member"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		revokedAt: timestamp("revoked_at", { withTimezone: true }),
	},
	(t) => [
		uniqueIndex("one_invite_per_email")
			.on(sql`lower(${t.email})`)
			.where(sql`${t.revokedAt} is null`),
	],
);

export const organization = pgTable(
	"organization",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		name: text("name").notNull(),
		domain: text("domain"),
		notes: text("notes"),
		kind: text("kind").$type<OrganizationKind>().notNull().default("company"),
		aliases: text("aliases").array().notNull().default([]),
		logoUrl: text("logo_url"),
		logoStyle: text("logo_style").$type<LogoStyle>(),
		logoOriginalUrl: text("logo_original_url"),
		linkedinUrl: text("linkedin_url"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		...embeddingColumns,
	},
	(t) => [
		index("organization_kind_idx").on(t.kind),
		index("organization_linkedin_idx").on(t.linkedinUrl),
		check(
			"organization_logo_together",
			sql`(${t.logoUrl} is null) = (${t.logoStyle} is null) and (${t.logoUrl} is null) = (${t.logoOriginalUrl} is null)`,
		),
		index("organization_embedding_idx").using(
			"hnsw",
			t.embedding.op("vector_cosine_ops"),
		),
	],
);

export const contact = pgTable(
	"contact",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		name: text("name"),
		email: text("email"),
		title: text("title"),
		alternateEmails: text("alternate_emails").array().notNull().default([]),
		phone: text("phone"),
		phoneUnverified: text("phone_unverified"),
		organizationId: uuid("organization_id").references(() => organization.id, {
			onDelete: "set null",
		}),
		company: text("company"),
		status: text("status").$type<ContactStatus>().notNull().default("prospect"),
		segment: text("segment").$type<Segment>().notNull().default("network"),
		university: text("university"),
		universityId: uuid("university_id").references(() => organization.id, {
			onDelete: "set null",
		}),
		linkedinUrl: text("linkedin_url"),
		image: text("image"),
		linkedinCheckedAt: timestamp("linkedin_checked_at", { withTimezone: true }),
		linkedinOutcome: text("linkedin_outcome").$type<LinkedInOutcome>(),
		unsubscribeToken: text("unsubscribe_token")
			.notNull()
			.default(
				sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`,
			),
		unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
		tags: text("tags").array().notNull().default([]),
		pocs: text("pocs").array().notNull().default([]),
		notes: text("notes"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		deletedAt: timestamp("deleted_at", { withTimezone: true }),
		...embeddingColumns,
	},
	(t) => [
		uniqueIndex("one_contact_per_email")
			.on(sql`lower(${t.email})`)
			.where(sql`${t.deletedAt} is null`),
		index("contact_organization_idx").on(t.organizationId),
		index("contact_university_idx").on(t.universityId),
		index("contact_status_idx").on(t.status),
		index("contact_segment_idx").on(t.segment),
		index("contact_linkedin_idx")
			.on(t.linkedinUrl)
			.where(sql`${t.deletedAt} is null`),
		uniqueIndex("one_contact_per_linkedin")
			.on(t.linkedinUrl)
			.where(
				sql`${t.deletedAt} is null and ${t.linkedinUrl} like 'https://www.linkedin.com/in/%'`,
			),
		uniqueIndex("one_unsubscribe_token").on(t.unsubscribeToken),
		check("contact_phone_e164", sql`${t.phone} ~ '^\\+[1-9][0-9]{6,14}$'`),
		check(
			"contact_phone_pair",
			sql`${t.phone} is null or ${t.phoneUnverified} is null`,
		),
		index("contact_embedding_idx").using(
			"hnsw",
			t.embedding.op("vector_cosine_ops"),
		),
	],
);

export const experience = pgTable(
	"experience",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		kind: text("kind").$type<ExperienceKind>().notNull(),
		organizationId: uuid("organization_id").references(() => organization.id, {
			onDelete: "set null",
		}),
		name: text("name"),
		title: text("title"),
		startOn: text("start_on"),
		endOn: text("end_on"),
		program: text("program"),
		cycle: text("cycle"),
		listed: integer("listed"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		index("experience_contact_idx").on(t.contactId, t.kind),
		index("experience_organization_idx").on(t.organizationId),
		uniqueIndex("one_experience_per_cycle")
			.on(
				t.contactId,
				t.kind,
				sql`coalesce(${t.organizationId}::text, lower(${t.name}), '')`,
				sql`lower(coalesce(${t.title}, ''))`,
				t.program,
				t.cycle,
			)
			.where(sql`${t.cycle} is not null`),
		check("experience_kind", sql`${t.kind} in ('work', 'education')`),
		check(
			"experience_dates",
			sql`${t.startOn} ~ '^[0-9]{4}(-(0[1-9]|1[0-2]))?$' and ${t.endOn} ~ '^[0-9]{4}(-(0[1-9]|1[0-2]))?$'`,
		),
	],
);

export const profileSnapshot = pgTable(
	"profile_snapshot",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		provider: text("provider").notNull(),
		url: text("url").notNull(),
		fetchedAt: timestamp("fetched_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		checkedAt: timestamp("checked_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		outcome: text("outcome").$type<LinkedInOutcome>().notNull(),
		raw: jsonb("raw").$type<TregResponse>().notNull(),
		contentHash: text("content_hash").notNull(),
		costUsd: doublePrecision("cost_usd").notNull().default(0),
		ingestedAt: timestamp("ingested_at", { withTimezone: true }),
	},
	(t) => [
		index("profile_snapshot_contact_idx").on(t.contactId, t.fetchedAt.desc()),
	],
);

export const tag = pgTable(
	"tag",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		name: text("name").notNull(),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [uniqueIndex("one_tag_per_name").on(sql`lower(${t.name})`)],
);

export const interaction = pgTable(
	"interaction",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		occurredAt: timestamp("occurred_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		topic: text("topic"),
		summary: text("summary").notNull(),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		index("interaction_contact_idx").on(t.contactId, t.occurredAt.desc()),
	],
);

export const duplicateDismissal = pgTable(
	"duplicate_dismissal",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		contactA: uuid("contact_a")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		contactB: uuid("contact_b")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [uniqueIndex("one_dismissal_per_pair").on(t.contactA, t.contactB)],
);

export const application = pgTable(
	"application",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		program: text("program").notNull(),
		cycle: text("cycle").notNull(),
		stage: text("stage").$type<ApplicationStage>().notNull().default("applied"),
		answers: jsonb("answers").$type<Answer[]>().notNull().default([]),
		submittedAt: timestamp("submitted_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		uniqueIndex("one_application_per_cycle").on(
			t.contactId,
			t.program,
			t.cycle,
		),
		index("application_review_idx").on(t.program, t.cycle, t.stage),
	],
);

export const campaign = pgTable("campaign", {
	id: uuid("id").primaryKey().defaultRandom(),
	name: text("name").notNull(),
	subject: text("subject").notNull().default(""),
	body: text("body").notNull().default(""),
	filter: jsonb("filter").$type<RecipientFilter>(),
	status: text("status").$type<CampaignStatus>().notNull().default("draft"),
	createdBy: text("created_by").references(() => user.id, {
		onDelete: "set null",
	}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	sentAt: timestamp("sent_at", { withTimezone: true }),
});

export const campaignBatch = pgTable(
	"campaign_batch",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		campaignId: uuid("campaign_id")
			.notNull()
			.references(() => campaign.id, { onDelete: "cascade" }),
		payload: jsonb("payload").$type<Outgoing[]>().notNull(),
		recipientIds: uuid("recipient_ids").array().notNull(),
		attempts: integer("attempts").notNull().default(0),
		attemptedAt: timestamp("attempted_at", { withTimezone: true }),
		error: text("error"),
		settledAt: timestamp("settled_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index("campaign_batch_open_idx").on(t.campaignId, t.settledAt)],
);

export const campaignRecipient = pgTable(
	"campaign_recipient",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		campaignId: uuid("campaign_id")
			.notNull()
			.references(() => campaign.id, { onDelete: "cascade" }),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		email: text("email").notNull(),
		status: text("status").$type<RecipientStatus>().notNull().default("queued"),
		batchId: uuid("batch_id").references(() => campaignBatch.id, {
			onDelete: "set null",
		}),
		resendId: text("resend_id"),
		error: text("error"),
		sentAt: timestamp("sent_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		uniqueIndex("one_recipient_per_campaign").on(t.campaignId, t.contactId),
		index("campaign_recipient_status_idx").on(t.campaignId, t.status),
		index("campaign_recipient_batch_idx").on(t.batchId),
		index("campaign_recipient_resend_idx").on(t.resendId),
	],
);

export const event = pgTable("event", {
	id: uuid("id").primaryKey().defaultRandom(),
	name: text("name").notNull(),
	date: date("date", { mode: "string" }),
	notes: text("notes"),
	createdBy: text("created_by").references(() => user.id, {
		onDelete: "set null",
	}),
	spreadsheetId: text("spreadsheet_id"),
	spreadsheetUrl: text("spreadsheet_url"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const eventGuest = pgTable(
	"event_guest",
	{
		eventId: uuid("event_id")
			.notNull()
			.references(() => event.id, { onDelete: "cascade" }),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		position: integer("position").notNull().default(0),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		primaryKey({ columns: [t.eventId, t.contactId] }),
		index("event_guest_contact_idx").on(t.contactId),
	],
);

export const post = pgTable(
	"post",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		slug: text("slug").notNull().unique(),
		name: text("name").notNull(),
		description: text("description"),
		subtitle: text("subtitle"),
		doc: jsonb("doc").$type<PostDoc>().notNull(),
		status: text("status").$type<PostStatus>().notNull().default("draft"),
		visibility: text("visibility")
			.$type<PostVisibility>()
			.notNull()
			.default("private"),
		kind: text("kind").$type<PostKind>().notNull().default("post"),
		publishedAt: timestamp("published_at", { withTimezone: true }),
		dateLabel: text("date_label"),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		...embeddingColumns,
	},
	(t) => [
		index("post_embedding_idx").using(
			"hnsw",
			t.embedding.op("vector_cosine_ops"),
		),
		index("post_updated_idx").on(t.updatedAt.desc()),
	],
);

export const postRevision = pgTable(
	"post_revision",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		postId: uuid("post_id")
			.notNull()
			.references(() => post.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		doc: jsonb("doc").notNull(),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index("post_revision_post_idx").on(t.postId, t.createdAt.desc())],
);

export const link = pgTable(
	"link",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		ref: text("ref").notNull().unique(),
		contactId: uuid("contact_id")
			.notNull()
			.references(() => contact.id, { onDelete: "cascade" }),
		postId: uuid("post_id")
			.notNull()
			.references(() => post.id, { onDelete: "restrict" }),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		revokedAt: timestamp("revoked_at", { withTimezone: true }),
	},
	(t) => [
		uniqueIndex("one_link_per_contact_per_post").on(t.contactId, t.postId),
		index("link_post_idx").on(t.postId),
	],
);

export const linkEvent = pgTable(
	"link_event",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		ref: text("ref")
			.notNull()
			.references(() => link.ref, { onDelete: "cascade" }),
		kind: text("kind").notNull(),
		userAgent: text("user_agent"),
		ip: text("ip"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index("link_event_ref_idx").on(t.ref, t.createdAt.desc())],
);

export const integration = pgTable(
	"integration",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").notNull(),
		email: text("email").notNull(),
		scopes: text("scopes").array().notNull().default([]),
		refreshToken: text("refresh_token").notNull(),
		accessToken: text("access_token"),
		accessTokenExpiresAt: timestamp("access_token_expires_at", {
			withTimezone: true,
		}),
		connectedAt: timestamp("connected_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [uniqueIndex("one_integration_per_user").on(t.userId, t.provider)],
);

export const activity = pgTable(
	"activity",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		actorUserId: text("actor_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		entityType: text("entity_type").notNull(),
		entityId: text("entity_id").notNull(),
		verb: text("verb").notNull(),
		field: text("field"),
		oldValue: text("old_value"),
		newValue: text("new_value"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [
		index("activity_entity_idx").on(
			t.entityType,
			t.entityId,
			t.createdAt.desc(),
		),
	],
);

export const aiConversation = pgTable(
	"ai_conversation",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		state: jsonb("state").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [index("ai_conversation_user_idx").on(t.userId, t.updatedAt.desc())],
);

export const organizationRelations = relations(organization, ({ many }) => ({
	contacts: many(contact, { relationName: "organization" }),
	students: many(contact, { relationName: "university" }),
}));

export const contactRelations = relations(contact, ({ one, many }) => ({
	organization: one(organization, {
		fields: [contact.organizationId],
		references: [organization.id],
		relationName: "organization",
	}),
	university: one(organization, {
		fields: [contact.universityId],
		references: [organization.id],
		relationName: "university",
	}),
	links: many(link),
	interactions: many(interaction),
	applications: many(application),
	campaigns: many(campaignRecipient),
	experiences: many(experience),
}));

export const experienceRelations = relations(experience, ({ one }) => ({
	contact: one(contact, {
		fields: [experience.contactId],
		references: [contact.id],
	}),
	organization: one(organization, {
		fields: [experience.organizationId],
		references: [organization.id],
	}),
}));

export const applicationRelations = relations(application, ({ one }) => ({
	contact: one(contact, {
		fields: [application.contactId],
		references: [contact.id],
	}),
}));

export const campaignRelations = relations(campaign, ({ many }) => ({
	recipients: many(campaignRecipient),
	batches: many(campaignBatch),
}));

export const campaignRecipientRelations = relations(
	campaignRecipient,
	({ one }) => ({
		campaign: one(campaign, {
			fields: [campaignRecipient.campaignId],
			references: [campaign.id],
		}),
		contact: one(contact, {
			fields: [campaignRecipient.contactId],
			references: [contact.id],
		}),
	}),
);

export const interactionRelations = relations(interaction, ({ one }) => ({
	contact: one(contact, {
		fields: [interaction.contactId],
		references: [contact.id],
	}),
}));

export const postRelations = relations(post, ({ many }) => ({
	links: many(link),
	revisions: many(postRevision),
}));

export const postRevisionRelations = relations(postRevision, ({ one }) => ({
	post: one(post, { fields: [postRevision.postId], references: [post.id] }),
}));

export const linkRelations = relations(link, ({ one, many }) => ({
	contact: one(contact, {
		fields: [link.contactId],
		references: [contact.id],
	}),
	post: one(post, {
		fields: [link.postId],
		references: [post.id],
	}),
	events: many(linkEvent),
}));

export const linkEventRelations = relations(linkEvent, ({ one }) => ({
	link: one(link, { fields: [linkEvent.ref], references: [link.ref] }),
}));
