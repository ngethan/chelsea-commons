import { describe, expect, it } from "vitest";
import { authorization, bucketFromEnv, encodeKey, putObject } from "./storage";

const bucket = {
	accountId: "acct",
	bucket: "images",
	accessKeyId: "AKID",
	secretAccessKey: "secret",
	publicUrl: "https://pub.example.dev",
};

describe("R2 storage", () => {
	it("signs the AWS documentation's GET Object example", () => {
		expect(
			authorization({
				method: "GET",
				path: "/test.txt",
				region: "us-east-1",
				accessKeyId: "AKIAIOSFODNN7EXAMPLE",
				secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
				headers: {
					host: "examplebucket.s3.amazonaws.com",
					range: "bytes=0-9",
					"x-amz-content-sha256":
						"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
					"x-amz-date": "20130524T000000Z",
				},
			}),
		).toBe(
			"AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
		);
	});

	it("puts an object with its type and an immutable cache, and answers its public URL", async () => {
		const sent: { url: string; init: RequestInit }[] = [];
		const fetch = async (url: string | URL | Request, init?: RequestInit) => {
			sent.push({ url: String(url), init: init ?? {} });
			return new Response(null, { status: 200 });
		};
		const url = await putObject(
			"logos/abc.png",
			new TextEncoder().encode("hello"),
			"image/png",
			{ bucket, fetch, now: new Date("2026-11-30T12:00:00.000Z") },
		);
		expect(url).toBe("https://pub.example.dev/logos/abc.png");
		expect(sent).toHaveLength(1);
		expect(sent[0].url).toBe(
			"https://acct.r2.cloudflarestorage.com/images/logos/abc.png",
		);
		expect(sent[0].init.method).toBe("PUT");
		expect(sent[0].init.headers).toMatchObject({
			"content-type": "image/png",
			"cache-control": "public, max-age=31536000, immutable",
			"x-amz-date": "20261130T120000Z",
			"x-amz-content-sha256":
				"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
		});
		expect(
			(sent[0].init.headers as Record<string, string>).authorization,
		).toMatch(
			/^AWS4-HMAC-SHA256 Credential=AKID\/20261130\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
		);
	});

	it("throws when R2 refuses the object", async () => {
		const fetch = async () => new Response("denied", { status: 403 });
		await expect(
			putObject("logos/abc.png", new Uint8Array([1]), "image/png", {
				bucket,
				fetch,
			}),
		).rejects.toThrow("R2 refused logos/abc.png with 403");
	});

	it("is configured only when all five variables are set", () => {
		const env = {
			R2_ACCOUNT_ID: "a",
			R2_BUCKET: "b",
			R2_ACCESS_KEY_ID: "c",
			R2_SECRET_ACCESS_KEY: "d",
			R2_PUBLIC_URL: "https://e",
		};
		expect(bucketFromEnv(env)).toEqual({
			accountId: "a",
			bucket: "b",
			accessKeyId: "c",
			secretAccessKey: "d",
			publicUrl: "https://e",
		});
		expect(bucketFromEnv({ ...env, R2_PUBLIC_URL: "" })).toBeNull();
	});

	it("percent-encodes each key segment the way S3 signs it", () => {
		expect(encodeKey("writing/a b(1)!.jpg")).toBe(
			"writing/a%20b%281%29%21.jpg",
		);
	});
});
