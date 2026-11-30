export function appBaseUrl(): string {
	return (
		process.env.BETTER_AUTH_URL ??
		(process.env.VERCEL_URL
			? `https://${process.env.VERCEL_URL}`
			: undefined) ??
		"http://localhost:3000"
	);
}
