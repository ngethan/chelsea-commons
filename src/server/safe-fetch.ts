import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import { type LookupFunction, isIP } from "node:net";
import { Agent } from "undici";

const TIMEOUT_MS = 4000;

export function isPublicAddress(ip: string): boolean {
	const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
	if (isIP(v4) === 4) {
		const [a, b] = v4.split(".").map(Number);
		return !(
			a === 0 ||
			a === 10 ||
			a === 127 ||
			a >= 224 ||
			(a === 100 && b >= 64 && b <= 127) ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			(a === 192 && b === 0) ||
			(a === 198 && (b === 18 || b === 19))
		);
	}
	if (isIP(ip) !== 6) return false;
	const low = ip.toLowerCase();
	return !(
		low === "::" ||
		low === "::1" ||
		/^f[cd]/.test(low) ||
		/^fe[89ab]/.test(low) ||
		low.startsWith("ff") ||
		low.startsWith("64:ff9b")
	);
}

const HOST =
	/^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const until = <T>(work: Promise<T>, signal: AbortSignal) =>
	new Promise<T>((resolve, reject) => {
		signal.throwIfAborted();
		signal.addEventListener("abort", () => reject(signal.reason), {
			once: true,
		});
		work.then(resolve, reject);
	});

async function publicAddresses(
	hostname: string,
	signal: AbortSignal,
): Promise<LookupAddress[] | null> {
	const host = hostname.toLowerCase();
	if (
		!HOST.test(host) ||
		/\.(local|localhost|internal|lan|home|arpa)$/.test(host)
	)
		return null;
	try {
		const addresses = await until(
			lookup(host, { all: true, verbatim: true }),
			signal,
		);
		return addresses.length > 0 &&
			addresses.every((a) => isPublicAddress(a.address))
			? addresses
			: null;
	} catch {
		return null;
	}
}

const pinnedTo =
	(addresses: LookupAddress[]): LookupFunction =>
	(_host, options, done) =>
		options.all
			? done(null, addresses)
			: done(null, addresses[0].address, addresses[0].family);

export async function safeGet(
	start: string,
	maxBytes: number,
	budget?: AbortSignal,
): Promise<{ url: URL; type: string; bytes: Uint8Array } | null> {
	let url: URL;
	try {
		url = new URL(start);
	} catch {
		return null;
	}
	const signal = AbortSignal.any([
		AbortSignal.timeout(TIMEOUT_MS),
		...(budget ? [budget] : []),
	]);
	for (let hop = 0; hop < 5; hop++) {
		if (url.protocol !== "https:" || url.username || url.password) return null;
		if (url.port && url.port !== "443") return null;
		const addresses = await publicAddresses(url.hostname, signal);
		if (!addresses) return null;
		const dispatcher = new Agent({ connect: { lookup: pinnedTo(addresses) } });
		try {
			let res: Response;
			try {
				res = await fetch(url, {
					redirect: "manual",
					signal,
					dispatcher,
					headers: {
						"user-agent":
							"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
					},
				} as RequestInit);
			} catch {
				return null;
			}
			if (res.status >= 300 && res.status < 400) {
				const next = res.headers.get("location");
				await res.body?.cancel().catch(() => {});
				if (!next || !URL.canParse(next, url)) return null;
				url = new URL(next, url);
				if (url.protocol === "http:") url.protocol = "https:";
				continue;
			}
			if (!res.ok || !res.body) {
				await res.body?.cancel().catch(() => {});
				return null;
			}
			const declared = Number(res.headers.get("content-length") ?? 0);
			if (declared > maxBytes) {
				await res.body.cancel().catch(() => {});
				return null;
			}
			const chunks: Uint8Array[] = [];
			let size = 0;
			try {
				for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
					size += chunk.length;
					if (size > maxBytes) return null;
					chunks.push(chunk);
				}
			} catch {
				return null;
			}
			const bytes = new Uint8Array(size);
			let at = 0;
			for (const c of chunks) {
				bytes.set(c, at);
				at += c.length;
			}
			return { url, type: res.headers.get("content-type") ?? "", bytes };
		} finally {
			dispatcher.destroy().catch(() => {});
		}
	}
	return null;
}
