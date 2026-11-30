import { isAdmin } from "@/lib/roles";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/settings/")({
	beforeLoad: ({ context }) => {
		throw redirect({
			to: isAdmin(context.user?.role)
				? "/admin/settings/users"
				: "/admin/settings/integrations",
		});
	},
});
