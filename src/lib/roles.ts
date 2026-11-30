export const ROLES = ["owner", "admin", "member", "viewer"] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
	owner: "Owner",
	admin: "Admin",
	member: "Member",
	viewer: "Viewer",
};

export const DEFAULT_ROLE: Role = "member";

export function isRole(value: unknown): value is Role {
	return (
		typeof value === "string" && (ROLES as readonly string[]).includes(value)
	);
}

export function isAdmin(role: Role | null | undefined): boolean {
	return role === "owner" || role === "admin";
}

export function canEditPeople(role: Role | null | undefined): boolean {
	return role === "owner";
}

export function assignableRoles(role: Role | null | undefined): Role[] {
	if (role === "owner") return [...ROLES];
	if (role === "admin") return ["member", "viewer"];
	return [];
}
