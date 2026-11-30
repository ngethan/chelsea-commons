import { PageHead } from "@/components/admin/primitives";
import { isAdmin } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { Link, useRouteContext } from "@tanstack/react-router";
import type * as React from "react";

const SECTIONS = [
	{ label: "Users", to: "/admin/settings/users", show: isAdmin },
	{
		label: "Integrations",
		to: "/admin/settings/integrations",
		show: () => true,
	},
] as const;

export function SettingsHead({ actions }: { actions?: React.ReactNode }) {
	const { user } = useRouteContext({ from: "/admin" });
	const sections = SECTIONS.filter((s) => s.show(user?.role));

	return (
		<PageHead
			title="Settings"
			actions={actions}
			toolbar={
				sections.length > 1 ? (
					<nav aria-label="Settings" className="flex items-center gap-0.5">
						{sections.map((section) => (
							<Link
								key={section.to}
								to={section.to}
								activeOptions={{ exact: true }}
								preload="intent"
								className={cn(
									"flex h-7 items-center rounded-full px-3 text-[12.5px] no-underline transition-colors",
									"text-muted-foreground hover:bg-hover-muted hover:text-foreground",
									"data-[status=active]:bg-secondary data-[status=active]:text-foreground",
								)}
							>
								{section.label}
							</Link>
						))}
					</nav>
				) : undefined
			}
		/>
	);
}
