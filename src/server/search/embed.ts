import { EMBEDDING_DIMENSIONS } from "@/db/schema";

const MODEL = "text-embedding-3-small";
const ENDPOINT = "https://api.openai.com/v1/embeddings";

export class EmbeddingsUnavailable extends Error {
	constructor() {
		super("OPENAI_API_KEY is not set, so nothing can be embedded.");
		this.name = "EmbeddingsUnavailable";
	}
}

export function embeddingsConfigured(): boolean {
	return Boolean(process.env.OPENAI_API_KEY);
}

export async function embed(texts: string[]): Promise<number[][]> {
	if (texts.length === 0) return [];

	const key = process.env.OPENAI_API_KEY;
	if (!key) throw new EmbeddingsUnavailable();

	const res = await fetch(ENDPOINT, {
		method: "POST",
		headers: {
			authorization: `Bearer ${key}`,
			"content-type": "application/json",
		},
		body: JSON.stringify({
			model: MODEL,
			input: texts,
			dimensions: EMBEDDING_DIMENSIONS,
		}),
	});

	if (!res.ok) {
		const body = await res.text().catch(() => "");
		throw new Error(`Embedding request failed (${res.status}): ${body}`);
	}

	const json = (await res.json()) as {
		data: Array<{ index: number; embedding: number[] }>;
	};

	const out: number[][] = new Array(texts.length);
	for (const item of json.data) {
		if (item.embedding.length !== EMBEDDING_DIMENSIONS) {
			throw new Error(
				`Expected ${EMBEDDING_DIMENSIONS} dimensions, got ${item.embedding.length}.`,
			);
		}
		out[item.index] = item.embedding;
	}
	return out;
}
