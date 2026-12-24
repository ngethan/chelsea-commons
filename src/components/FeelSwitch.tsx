import { useEffect, useState } from "react";
import { FEELS, chosen } from "./feels";

/** TEMPORARY, see feels.ts. Never shows on the real site. */
export function FeelSwitch() {
	const [feel, setFeel] = useState<number | null>(null);
	useEffect(() => {
		if (location.hostname.endsWith("chelseacommons.co")) return;
		const asked = Number(new URLSearchParams(location.search).get("feel"));
		if (asked in FEELS) chosen.feel = asked;
		setFeel(chosen.feel);
	}, []);
	if (!feel) return null;
	return (
		<fieldset
			aria-label="Ring feel"
			className="in-[[data-intro]]:hidden fixed right-3 bottom-3 z-90 flex items-center gap-0.5 rounded-full border border-border bg-white p-1 text-xs text-black"
		>
			{Object.keys(FEELS).map((n) => (
				<button
					key={n}
					type="button"
					aria-pressed={+n === feel}
					className="size-7 rounded-full aria-pressed:bg-black aria-pressed:text-white"
					onClick={() => {
						chosen.feel = +n;
						setFeel(+n);
						history.replaceState(history.state, "", `?feel=${n}`);
					}}
				>
					{n}
				</button>
			))}
		</fieldset>
	);
}
