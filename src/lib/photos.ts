export type Photo = { src: string; alt: string };

export function photoColumns(count: number): string {
	if (count === 1) return "grid-cols-1";
	if (count === 2 || count === 4) return "grid-cols-2";
	return "grid-cols-2 md:grid-cols-3";
}

export function optimized(src: string, width: number): string {
	if (!optimizable(src)) return src;
	return `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=80`;
}

export function optimizable(src: string): boolean {
	if (import.meta.env.DEV) return false;
	return src.includes(".public.blob.vercel-storage.com");
}

export function parsePhotos(value: unknown): Photo[] {
	if (!Array.isArray(value)) return [];
	return value
		.map((entry) => {
			if (typeof entry === "string") return { src: entry, alt: "" };
			if (!entry || typeof entry !== "object") return null;
			const { src, alt } = entry as Record<string, unknown>;
			if (typeof src !== "string" || !src) return null;
			return { src, alt: typeof alt === "string" ? alt : "" };
		})
		.filter((photo): photo is Photo => photo !== null);
}
