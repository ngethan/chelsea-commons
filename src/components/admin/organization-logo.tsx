import {
	type LogoStyle,
	type OrganizationKind,
	kindParam,
} from "@/lib/organization-kind";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { Building2, GraduationCap } from "lucide-react";

const SIZE = {
	xs: "size-5",
	sm: "size-7",
	xl: "size-14",
} as const;

const ICON_SIZE = {
	xs: "size-3",
	sm: "size-4",
	xl: "size-7",
} as const;

const KIND_ICON = { company: Building2, university: GraduationCap };

export function OrganizationLogo({
	logoUrl,
	logoStyle,
	kind,
	size = "xs",
	className,
}: {
	logoUrl: string | null | undefined;
	logoStyle?: LogoStyle | null;
	kind: OrganizationKind;
	size?: keyof typeof SIZE;
	className?: string;
}) {
	if (!logoUrl) {
		const Icon = KIND_ICON[kind];
		return (
			<span
				aria-hidden
				className={cn(
					"flex shrink-0 items-center justify-center rounded-[4px] bg-foreground/10 text-muted-foreground",
					SIZE[size],
					className,
				)}
			>
				<Icon className={ICON_SIZE[size]} />
			</span>
		);
	}
	const img = (
		<img
			src={logoUrl}
			alt=""
			loading="lazy"
			decoding="async"
			className={cn(
				"shrink-0 object-contain",
				logoStyle === "tile" ? "size-[78%]" : SIZE[size],
				logoStyle !== "tile" && className,
			)}
		/>
	);
	if (logoStyle !== "tile") return img;
	return (
		<span
			className={cn(
				"flex shrink-0 items-center justify-center bg-neutral-100",
				SIZE[size],
				className,
			)}
		>
			{img}
		</span>
	);
}

export function OrganizationName({
	id,
	kind,
	name,
	text,
	logo,
}: {
	id: string | null | undefined;
	kind: OrganizationKind;
	name: string | null | undefined;
	text?: string | null;
	logo?: { url: string | null | undefined; style?: LogoStyle | null };
}) {
	const mark = logo && (
		<OrganizationLogo logoUrl={logo.url} logoStyle={logo.style} kind={kind} />
	);
	if (id && name)
		return (
			<Link
				to="/admin/organizations/$id"
				params={{ id }}
				search={{ kind: kindParam(kind) }}
				onClick={(e) => e.stopPropagation()}
				className="link-static inline-flex min-w-0 max-w-full items-center gap-2 hover:text-foreground hover:underline"
			>
				{mark}
				<span className="truncate">{name}</span>
			</Link>
		);
	if (!text) return null;
	return (
		<span className="inline-flex min-w-0 max-w-full items-center gap-2">
			{mark}
			<span className="truncate">{text}</span>
		</span>
	);
}
