import { AdminShell } from "@/components/admin/shell";
import { readSidebarOpen } from "@/lib/sidebar-state";
import { buildSeoTags } from "@/site-config";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { useRef } from "react";
import type { RouterContext } from "./__root";

export const Route = createFileRoute("/admin")({
	beforeLoad: async ({ context, location, cause }) => {
		const user = await sessionFor(context.api, cause);
		if (!user) {
			throw redirect({
				to: "/sign-in",
				search: { next: location.href },
			});
		}
		return { user, sidebarOpen: readSidebarOpen() };
	},
	head: () => ({
		...buildSeoTags({
			title: "Admin | Chelsea Commons",
			description: "Admin.",
			path: "/admin",
			robots: "noindex, nofollow",
		}),
		styles: [
			{
				children: "body::after{display:none}",
			},
		],
	}),
	component: AdminLayout,
});

type Api = RouterContext["api"];
type Viewer = NonNullable<Awaited<ReturnType<Api["auth"]["session"]["query"]>>>;

let remembered: { at: number; user: Viewer | null } | null = null;
const REMEMBER_FOR = 60_000;

async function sessionFor(
	api: Api,
	cause: "enter" | "stay" | "preload",
): Promise<Viewer | null> {
	const client = typeof window !== "undefined";
	if (
		client &&
		cause === "stay" &&
		remembered &&
		Date.now() - remembered.at < REMEMBER_FOR
	) {
		return remembered.user;
	}
	const user = await api.auth.session.query();
	if (client) remembered = { at: Date.now(), user };
	return user;
}

function AdminLayout() {
	const context = Route.useRouteContext();

	const last = useRef(context.user);
	if (context.user) last.current = context.user;
	const user = last.current;
	if (!user) return null;

	return (
		<AdminShell
			defaultOpen={context.sidebarOpen ?? true}
			user={{
				id: user.id,
				name: user.name,
				email: user.email,
				image: user.image ?? null,
				role: user.role,
			}}
		>
			<Outlet />
		</AdminShell>
	);
}
