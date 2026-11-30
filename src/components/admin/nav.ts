import {
	Building2,
	CalendarDays,
	FileText,
	Inbox,
	Mail,
	Settings,
	Users,
} from "lucide-react";

export const NAV = [
	{ to: "/admin/contacts", label: "Contacts", icon: Users },
	{ to: "/admin/applications", label: "Applications", icon: Inbox },
	{ to: "/admin/organizations", label: "Organizations", icon: Building2 },
	{ to: "/admin/writing", label: "Writing", icon: FileText },
	{ to: "/admin/campaigns", label: "Campaigns", icon: Mail },
	{ to: "/admin/events", label: "Events", icon: CalendarDays },
	{ to: "/admin/settings", label: "Settings", icon: Settings },
] as const;
