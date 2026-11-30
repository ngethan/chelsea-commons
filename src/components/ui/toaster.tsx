"use client";

import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
	return (
		<Sonner
			position="bottom-right"
			offset={20}
			gap={8}
			visibleToasts={4}
			closeButton
			toastOptions={{ unstyled: true }}
			icons={{
				success: <CircleCheck className="size-4" />,
				info: <Info className="size-4" />,
				warning: <TriangleAlert className="size-4" />,
				error: <CircleAlert className="size-4" />,
			}}
			{...props}
		/>
	);
}
