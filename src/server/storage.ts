import { createHash, createHmac } from "node:crypto";

export type Bucket = {
	accountId: string;
	bucket: string;
	accessKeyId: string;
	secretAccessKey: string;
	publicUrl: string;
};

export function bucketFromEnv(env = process.env): Bucket | null {
	const {
		R2_ACCOUNT_ID: accountId,
		R2_BUCKET: bucket,
		R2_ACCESS_KEY_ID: accessKeyId,
		R2_SECRET_ACCESS_KEY: secretAccessKey,
		R2_PUBLIC_URL: publicUrl,
	} = env;
	return accountId && bucket && accessKeyId && secretAccessKey && publicUrl
		? { accountId, bucket, accessKeyId, secretAccessKey, publicUrl }
		: null;
}

export const storageConfigured = () => bucketFromEnv() !== null;

export const IMMUTABLE = "public, max-age=31536000, immutable";

const sha256 = (data: string | Uint8Array) =>
	createHash("sha256").update(data).digest("hex");

const hmac = (key: string | Buffer, data: string) =>
	createHmac("sha256", key).update(data).digest();

const encodeSegment = (segment: string) =>
	encodeURIComponent(segment).replace(
		/[!'()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
	);

export const encodeKey = (key: string) =>
	key.split("/").map(encodeSegment).join("/");

export function authorization(request: {
	method: string;
	path: string;
	headers: Record<string, string>;
	region: string;
	accessKeyId: string;
	secretAccessKey: string;
}): string {
	const { headers } = request;
	const amzDate = headers["x-amz-date"];
	const day = amzDate.slice(0, 8);
	const names = Object.keys(headers).sort();
	const canonical = [
		request.method,
		request.path,
		"",
		...names.map((name) => `${name}:${headers[name].trim()}`),
		"",
		names.join(";"),
		headers["x-amz-content-sha256"],
	].join("\n");
	const scope = `${day}/${request.region}/s3/aws4_request`;
	const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join(
		"\n",
	);
	const signingKey = hmac(
		hmac(
			hmac(hmac(`AWS4${request.secretAccessKey}`, day), request.region),
			"s3",
		),
		"aws4_request",
	);
	const signature = createHmac("sha256", signingKey)
		.update(toSign)
		.digest("hex");
	return `AWS4-HMAC-SHA256 Credential=${request.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
}

type Options = {
	body?: Uint8Array;
	headers?: Record<string, string>;
	signal?: AbortSignal;
	fetch?: typeof globalThis.fetch;
	bucket?: Bucket | null;
	now?: Date;
};

export async function r2Fetch(
	method: "PUT" | "GET" | "DELETE",
	key: string,
	{
		body,
		headers = {},
		signal,
		fetch = globalThis.fetch,
		bucket = bucketFromEnv(),
		now = new Date(),
	}: Options = {},
): Promise<Response> {
	if (!bucket) throw new Error("R2 storage is not configured.");
	const host = `${bucket.accountId}.r2.cloudflarestorage.com`;
	const path = `/${encodeSegment(bucket.bucket)}/${encodeKey(key)}`;
	const signed: Record<string, string> = {
		...headers,
		host,
		"x-amz-content-sha256": sha256(body ?? ""),
		"x-amz-date": now.toISOString().replace(/[-:]|\.\d{3}/g, ""),
	};
	const auth = authorization({
		method,
		path,
		headers: signed,
		region: "auto",
		accessKeyId: bucket.accessKeyId,
		secretAccessKey: bucket.secretAccessKey,
	});
	return fetch(`https://${host}${path}`, {
		method,
		body: body && Buffer.from(body),
		signal,
		headers: { ...signed, authorization: auth },
	});
}

export async function putObject(
	key: string,
	bytes: Uint8Array,
	type: string,
	options: Omit<Options, "body" | "headers"> = {},
): Promise<string> {
	const bucket = options.bucket ?? bucketFromEnv();
	if (!bucket) throw new Error("R2 storage is not configured.");
	const res = await r2Fetch("PUT", key, {
		...options,
		bucket,
		body: bytes,
		headers: { "content-type": type, "cache-control": IMMUTABLE },
	});
	await res.body?.cancel().catch(() => {});
	if (!res.ok) throw new Error(`R2 refused ${key} with ${res.status}`);
	return `${bucket.publicUrl}/${encodeKey(key)}`;
}
