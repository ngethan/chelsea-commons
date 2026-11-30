const HUES = [45, 85, 120, 150, 180, 210, 240, 270, 300] as const;

export function hueFor(id: string): number {
	let h = 2166136261;
	for (let i = 0; i < id.length; i++) {
		h ^= id.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return HUES[(h >>> 0) % HUES.length] as number;
}

export function avatarColors(id: string) {
	const hue = hueFor(id);
	return {
		backgroundColor: `oklch(0.31 0.055 ${hue})`,
		color: `oklch(0.88 0.062 ${hue})`,
	};
}

export function initialsFor(name?: string | null, email?: string | null) {
	const source = name?.trim() || email?.trim() || "";
	const parts = source.split(/[\s@._-]+/).filter(Boolean);
	return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}
