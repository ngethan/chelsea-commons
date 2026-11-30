import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { useState } from "react";

export function useUnsavedGuard(dirty: boolean, onClose: () => void) {
	const [pending, setPending] = useState<(() => void) | null>(null);

	const requestThen = (then: () => void) => {
		if (dirty) setPending(() => then);
		else then();
	};
	const requestClose = () => requestThen(onClose);

	const dialog = (
		<ConfirmDialog
			open={pending !== null}
			onOpenChange={(open) => !open && setPending(null)}
			title="Discard changes?"
			description="What you typed here has not been saved."
			action="Discard"
			onConfirm={() => {
				const then = pending;
				setPending(null);
				then?.();
			}}
		/>
	);

	return { requestClose, requestThen, dialog };
}
