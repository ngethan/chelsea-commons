import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { avatarColors, initialsFor } from "@/lib/avatar-hue";
import { cn } from "@/lib/utils";

export type Person = {
	id: string;
	name?: string | null;
	email?: string | null;
	image?: string | null;
};

const SIZE = {
	xs: { avatar: "size-5", text: "text-[9px]" },
	sm: { avatar: "size-7", text: "text-[11px]" },
	md: { avatar: "size-9", text: "text-[12.5px]" },
	lg: { avatar: "size-10", text: "text-[14px]" },
	xl: { avatar: "size-14", text: "text-[18px]" },
} as const;

export function PersonAvatar({
	person,
	size = "sm",
	zoom,
	className,
}: {
	person: Person;
	size?: keyof typeof SIZE;
	zoom?: boolean;
	className?: string;
}) {
	const avatar = (
		<Avatar className={cn(SIZE[size].avatar, className)}>
			{person.image && <AvatarImage src={person.image} alt="" />}
			<AvatarFallback
				className={cn("border-transparent", SIZE[size].text)}
				style={avatarColors(person.id)}
			>
				{initialsFor(person.name, person.email)}
			</AvatarFallback>
		</Avatar>
	);
	if (!zoom || !person.image) return avatar;
	const label = person.name || person.email || "Photo";
	return (
		<Dialog>
			<DialogTrigger
				aria-label={`${label}, full size`}
				className="shrink-0 cursor-zoom-in rounded-full"
			>
				{avatar}
			</DialogTrigger>
			<DialogContent
				showCloseButton={false}
				className="w-auto border-0 bg-transparent p-0 shadow-none sm:max-w-none"
			>
				<DialogTitle className="sr-only">{label}</DialogTitle>
				<DialogClose className="cursor-zoom-out">
					<img
						src={person.image}
						alt={label}
						className="max-h-[85vh] max-w-[90vw] min-w-[min(80vw,480px)] object-contain"
					/>
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}
