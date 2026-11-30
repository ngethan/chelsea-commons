import { toast as sonner } from "sonner";

const LIFETIME = { error: 7000, default: 5000 } as const;

type Options = { action?: { label: string; onClick: () => void } };

export const toast = {
	success: (message: string, options: Options = {}) =>
		sonner.success(message, {
			duration: options.action ? 8000 : LIFETIME.default,
			action: options.action,
		}),
	error: (message: string) =>
		sonner.error(message, { duration: LIFETIME.error }),
	info: (message: string) =>
		sonner.info(message, { duration: LIFETIME.default }),
	warning: (message: string) =>
		sonner.warning(message, { duration: LIFETIME.default }),
};

export function readableError(message: string): string {
	try {
		const issues: unknown = JSON.parse(message);
		if (Array.isArray(issues) && issues.length > 0) {
			const said = issues
				.map((issue) => (issue as { message?: unknown })?.message)
				.filter((m): m is string => typeof m === "string");
			if (said.length) return said.join(" ");
		}
	} catch {}
	return message;
}
