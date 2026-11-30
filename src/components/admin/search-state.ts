import { useNavigate, useRouter } from "@tanstack/react-router";
import { useRef } from "react";

type StringKey<S> = {
	[K in keyof S]-?: NonNullable<S[K]> extends string ? K : never;
}[keyof S];

export function useSearchState<S extends object>(search: S) {
	const navigate = useNavigate();
	const router = useRouter();
	const pushed = useRef(false);

	const set = (patch: Partial<S>) =>
		void navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
			replace: true,
		});

	const drawer = <K extends StringKey<S>>(
		key: K,
		options: { history?: boolean } = {},
	) => {
		const raw = search[key];
		return {
			value: raw ? (raw as NonNullable<S[K]>) : null,
			open: (value: NonNullable<S[K]>) => {
				if (!options.history || raw) return set({ [key]: value } as Partial<S>);
				pushed.current = true;
				void navigate({
					to: ".",
					search: (prev: Record<string, unknown>) => ({
						...prev,
						[key]: value,
					}),
					resetScroll: false,
				});
			},
			close: () => {
				if (options.history && pushed.current) {
					pushed.current = false;
					router.history.back();
				} else set({ [key]: undefined } as Partial<S>);
			},
		};
	};

	return { set, drawer };
}
