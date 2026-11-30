const AUTOMATED = [
	/slackbot/i,
	/twitterbot/i,
	/facebookexternalhit/i,
	/whatsapp/i,
	/telegrambot/i,
	/discordbot/i,
	/linkedinbot/i,
	/skypeuripreview/i,
	/redditbot/i,
	/embedly/i,
	/iframely/i,
	/googleimageproxy/i,
	/ms-office/i,
	/microsoft office/i,
	/outlook/i,
	/safelinks/i,
	/proofpoint/i,
	/mimecast/i,
	/barracuda/i,
	/symantec/i,
	/forcepoint/i,
	/urldefense/i,
	/curl\//i,
	/wget/i,
	/python-requests/i,
	/node-fetch/i,
	/axios/i,
	/headlesschrome/i,
	/phantomjs/i,
	/bot\b/i,
	/crawler/i,
	/spider/i,
	/preview/i,
	/scanner/i,
	/fetcher/i,
];

export function isAutomatedClick(
	userAgent: string | null | undefined,
): boolean {
	if (!userAgent || !userAgent.trim()) return true;
	return AUTOMATED.some((pattern) => pattern.test(userAgent));
}

export function isPrefetch(request: Request): boolean {
	const purpose =
		request.headers.get("sec-purpose") ??
		request.headers.get("purpose") ??
		request.headers.get("x-purpose");
	return Boolean(purpose && /prefetch|preview|prerender/i.test(purpose));
}

export function foldClicks(
	events: Iterable<{ ref: string; userAgent: string | null; at?: Date }>,
): Map<string, { clicks: number; firstAt: Date | null }> {
	const out = new Map<string, { clicks: number; firstAt: Date | null }>();
	for (const event of events) {
		if (isAutomatedClick(event.userAgent)) continue;
		const current = out.get(event.ref) ?? { clicks: 0, firstAt: null };
		current.clicks += 1;
		current.firstAt ??= event.at ?? null;
		out.set(event.ref, current);
	}
	return out;
}
