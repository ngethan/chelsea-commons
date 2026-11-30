export function isEditingProse(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLElement &&
		target.closest('[contenteditable="true"]') !== null
	);
}
