"use client";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type * as React from "react";
import { DayPicker } from "react-day-picker";

function Calendar({
	className,
	classNames,
	showOutsideDays = true,
	components,
	...props
}: React.ComponentProps<typeof DayPicker>) {
	return (
		<DayPicker
			showOutsideDays={showOutsideDays}
			className={cn("w-fit p-3 text-[13px] text-foreground", className)}
			classNames={{
				months: "relative flex flex-col",
				month: "flex flex-col gap-3",
				nav: "absolute inset-x-0 top-0 flex h-7 items-center justify-between",
				button_previous: buttonVariants({ variant: "icon", size: "icon-xs" }),
				button_next: buttonVariants({ variant: "icon", size: "icon-xs" }),
				month_caption: "flex h-7 items-center justify-center",
				caption_label: "text-[13px] font-medium",
				month_grid: "border-collapse",
				weekdays: "flex",
				weekday:
					"w-9 pb-1 text-center text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground",
				week: "flex",
				day: "group/day size-9 p-0 text-center",
				day_button: cn(
					"size-9 cursor-pointer rounded-none border border-transparent tabular-nums outline-none transition-colors",
					"hover:bg-hover-accent focus-visible:border-input-focus",
					"group-data-today/day:font-semibold group-data-today/day:underline group-data-today/day:underline-offset-4",
					"group-data-outside/day:text-muted-foreground/50",
					"group-data-selected/day:bg-foreground group-data-selected/day:text-background group-data-selected/day:hover:bg-foreground/90",
					"disabled:pointer-events-none disabled:opacity-40",
				),
				hidden: "invisible",
				...classNames,
			}}
			components={{
				Chevron: ({ orientation }) =>
					orientation === "left" ? <ChevronLeft /> : <ChevronRight />,
				...components,
			}}
			{...props}
		/>
	);
}

export { Calendar };
