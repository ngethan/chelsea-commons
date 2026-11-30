import type { OrganizationKind } from "@/lib/organization-kind";
import { z } from "zod";

const MODEL = "gpt-6-luna";
const ENDPOINT = "https://api.openai.com/v1/responses";
const BATCH = 80;
const CONCURRENCY = 4;
const TIMEOUT_MS = 60_000;

export type Classified = Array<{ name: string; domain: string | null }>;

const NOUN: Record<
	OrganizationKind,
	{ one: string; many: string; example: string }
> = {
	company: {
		one: "company",
		many: "companies",
		example:
			'"ramp." and "Ramp Inc" are Ramp (ramp.com). "Ramp and Stripe" names Ramp, then Stripe.',
	},
	university: {
		one: "university",
		many: "universities",
		example:
			'"UPenn", "Penn" and "University of Pennsylvania" are the University of Pennsylvania (upenn.edu). A school or college inside a university ("Wharton") is that university.',
	},
};

function instructions(kind: OrganizationKind) {
	const n = NOUN[kind];
	return [
		`People typed the name of a ${n.one} into a form. For each string, return the ${n.many} it names, in the order it names them. Usually that is one.`,
		`Only real ${n.many}. Be conservative in one direction only: an unknown small ${n.one} with a plausible name is still a ${n.one}. Random characters ("tqoiejptoqw"), jokes, non-answers ("N/A", "TBD", "not sure yet", "none yet") and sentences that name no ${n.one} return an empty list.`,
		`name: the ${n.one}'s canonical name. When it is the same ${n.one} as one in "known", return that known name exactly as written; when several known names are the same ${n.one}, return the most correct of them. Otherwise its official name, correctly capitalized, without legal suffixes like Inc or LLC.`,
		`domain: its primary website's domain, lowercase, no scheme or path, only when you are confident of it; otherwise null.`,
		n.example,
		`Return one result per input string, with its "i".`,
	].join("\n");
}

const answer = z.object({
	results: z.array(
		z.object({
			i: z.number(),
			organizations: z.array(
				z.object({ name: z.string(), domain: z.string().nullable() }),
			),
		}),
	),
});

const { $schema: _, ...SCHEMA } = z.toJSONSchema(answer);

const DOMAIN =
	/^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function domainOf(value: string | null): string | null {
	if (!value) return null;
	const host = value
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, "")
		.replace(/^www\./, "")
		.replace(/[/?#].*$/, "");
	return DOMAIN.test(host) ? host : null;
}

export async function classifyNames(
	kind: OrganizationKind,
	texts: string[],
	known: string[],
): Promise<Map<string, Classified>> {
	const out = new Map<string, Classified>();
	const key = process.env.OPENAI_API_KEY;
	const wanted = [...new Set(texts)];
	if (!key || wanted.length === 0) return out;

	const starts = Array.from(
		{ length: Math.ceil(wanted.length / BATCH) },
		(_, i) => i * BATCH,
	);
	const queue = [...starts];
	await Promise.all(
		Array.from({ length: CONCURRENCY }, async () => {
			for (
				let start = queue.shift();
				start !== undefined;
				start = queue.shift()
			) {
				const batch = wanted.slice(start, start + BATCH);
				try {
					for (const [text, found] of await ask(key, kind, batch, known))
						out.set(text, found);
				} catch (err) {
					console.error("[classify-names] batch failed", err);
				}
			}
		}),
	);
	return out;
}

async function ask(
	key: string,
	kind: OrganizationKind,
	batch: string[],
	known: string[],
): Promise<Map<string, Classified>> {
	const res = await fetch(ENDPOINT, {
		method: "POST",
		headers: {
			authorization: `Bearer ${key}`,
			"content-type": "application/json",
		},
		signal: AbortSignal.timeout(TIMEOUT_MS),
		body: JSON.stringify({
			model: MODEL,
			store: false,
			reasoning: { effort: "none" },
			instructions: instructions(kind),
			input: JSON.stringify({
				known,
				strings: batch.map((text, i) => ({ i, text })),
			}),
			text: {
				format: {
					type: "json_schema",
					name: "organizations",
					strict: true,
					schema: SCHEMA,
				},
			},
		}),
	});
	if (!res.ok) {
		const body = await res.text().catch(() => "");
		throw new Error(`Classifier request failed (${res.status}): ${body}`);
	}
	const json = (await res.json()) as {
		status?: string;
		output?: Array<{
			type: string;
			content?: Array<{ type: string; text?: string }>;
		}>;
	};
	if (json.status !== "completed")
		throw new Error(`Classifier answered ${json.status ?? "nothing"}.`);
	const text = json.output
		?.find((o) => o.type === "message")
		?.content?.find((c) => c.type === "output_text")?.text;
	if (!text) throw new Error("Classifier gave no answer.");
	const out = new Map<string, Classified>();
	for (const r of answer.parse(JSON.parse(text)).results) {
		const asked = batch[r.i];
		if (asked === undefined || out.has(asked)) continue;
		out.set(
			asked,
			r.organizations
				.map((o) => ({ name: o.name.trim(), domain: domainOf(o.domain) }))
				.filter((o) => o.name),
		);
	}
	return out;
}
