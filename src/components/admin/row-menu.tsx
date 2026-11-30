import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@/components/ui/context-menu";
import type { LucideIcon } from "lucide-react";
import type * as React from "react";

export type RowAction =
	| {
			label: string;
			icon?: LucideIcon;
			onSelect: () => void;
			disabled?: boolean;
	  }
	| "separator";

export function RowMenu({
	actions,
	children,
}: {
	actions: RowAction[];
	children: React.ReactElement;
}) {
	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
			<ContextMenuContent>
				{actions.map((action, index) =>
					action === "separator" ? (
						<ContextMenuSeparator key={`sep-${index}`} />
					) : (
						<ContextMenuItem
							key={action.label}
							disabled={action.disabled}
							onSelect={action.onSelect}
						>
							{action.icon && <action.icon />}
							{action.label}
						</ContextMenuItem>
					),
				)}
			</ContextMenuContent>
		</ContextMenu>
	);
}
