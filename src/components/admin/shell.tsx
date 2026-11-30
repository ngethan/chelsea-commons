import { AskDrawer, useAskShortcut } from "@/components/admin/ask/chat";
import { useAsk } from "@/components/admin/ask/use-ask";
import {
	CommandMenu,
	useCommandShortcut,
} from "@/components/admin/command-menu";
import { NAV } from "@/components/admin/nav";
import { Topbar } from "@/components/admin/topbar";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarTrigger,
} from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/toaster";
import type { Role } from "@/lib/roles";
import { Link, useRouterState } from "@tanstack/react-router";
import { CreativeCommons } from "lucide-react";
import type * as React from "react";
import { useCallback, useState } from "react";

export function AdminShell({
	user,
	children,
	defaultOpen = true,
}: {
	user: {
		id: string;
		name: string;
		email: string;
		image: string | null;
		role: Role;
	};
	children: React.ReactNode;
	defaultOpen?: boolean;
}) {
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const [commandOpen, setCommandOpen] = useState(false);
	const openCommand = useCallback(() => setCommandOpen(true), []);
	useCommandShortcut(openCommand);

	const [askOpen, setAskOpen] = useState(false);
	const openAsk = useCallback(() => setAskOpen(true), []);
	useAskShortcut(openAsk);
	const ask = useAsk();

	return (
		<>
			<SidebarProvider
				defaultOpen={defaultOpen}
				className="relative z-10 h-screen min-h-0"
			>
				<Sidebar collapsible="icon">
					<SidebarHeader className="relative h-14 shrink-0 flex-row items-center justify-between border-b border-sidebar-border px-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
						<Link
							to="/"
							className="font-serif text-[15px] uppercase tracking-[0.22em] no-underline transition-opacity duration-100 group-data-[collapsible=icon]:text-[13px] group-data-[collapsible=icon]:tracking-[0.18em] group-data-[collapsible=icon]:group-focus-within:opacity-0 group-data-[collapsible=icon]:group-hover:opacity-0"
						>
							XII
						</Link>
						<SidebarTrigger className="rounded-full opacity-0 transition-opacity duration-100 focus-visible:opacity-100 group-hover:opacity-100 group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1/2 group-data-[collapsible=icon]:left-1/2 group-data-[collapsible=icon]:-translate-x-1/2 group-data-[collapsible=icon]:-translate-y-1/2" />
					</SidebarHeader>

					<SidebarContent>
						<SidebarGroup className="p-2">
							<SidebarMenu>
								{NAV.map((item) => (
									<SidebarMenuItem key={item.to}>
										<SidebarMenuButton
											asChild
											isActive={pathname.startsWith(item.to)}
											tooltip={item.label}
											className="text-muted-foreground data-[active=true]:text-foreground hover:text-foreground"
										>
											<Link
												to={item.to}
												preload="intent"
												className="no-underline"
											>
												<item.icon />
												<span>{item.label}</span>
											</Link>
										</SidebarMenuButton>
									</SidebarMenuItem>
								))}
							</SidebarMenu>
						</SidebarGroup>
					</SidebarContent>

					<SidebarFooter className="border-t border-sidebar-border p-2">
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton
									onClick={openAsk}
									isActive={askOpen}
									tooltip="Ask AI"
									className="text-muted-foreground data-[active=true]:text-foreground hover:text-foreground"
								>
									<CreativeCommons />
									<span className="flex-1">Ask AI</span>
									<KbdGroup className="group-data-[collapsible=icon]:hidden">
										<Kbd>⌘</Kbd>
										<Kbd>J</Kbd>
									</KbdGroup>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarFooter>
				</Sidebar>

				<SidebarInset className="admin-main min-h-0 min-w-0 overflow-hidden bg-background">
					<Topbar user={user} onSearch={openCommand} />
					{children}
				</SidebarInset>

				<CommandMenu
					open={commandOpen}
					onOpenChange={setCommandOpen}
					onAsk={openAsk}
				/>
				<AskDrawer open={askOpen} onOpenChange={setAskOpen} ask={ask} />
			</SidebarProvider>

			<Toaster />
		</>
	);
}
