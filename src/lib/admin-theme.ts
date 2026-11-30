export function isAdminPath(pathname: string): boolean {
	if (/^\/admin\/writing\/[^/]+\/preview$/.test(pathname)) return false;
	return pathname.startsWith("/admin") || pathname.startsWith("/sign-in");
}

export const ADMIN_GROUND = "oklch(0.22 0 0)";
