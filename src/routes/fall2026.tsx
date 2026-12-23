import { createFileRoute, redirect } from "@tanstack/react-router";

// The Fall 2026 page is gone. Links to it that were already shared land on home.
export const Route = createFileRoute("/fall2026")({
	beforeLoad: () => {
		throw redirect({ to: "/" });
	},
});
