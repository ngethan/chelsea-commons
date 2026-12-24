import { useEffect, useState } from "react";

/**
 * TEMPORARY: compares the four openings on a preview. Never shows on the real
 * site. Once one is chosen, delete this file, its use in Navbar.tsx,
 * and the openings that lost.
 */
export function Compare() {
	const [playing, setPlaying] = useState<string | null>(null);
	useEffect(() => {
		if (location.hostname.endsWith("chelseacommons.co")) return;
		if (!/^\/(about|events)?\/?$/.test(location.pathname)) return;
		setPlaying(new URLSearchParams(location.search).get("intro") ?? "4");
	}, []);
	if (!playing) return null;
	return (
		<nav
			aria-label="Compare openings"
			className="fixed right-3 bottom-3 z-90 flex items-center gap-0.5 rounded-full border border-border bg-white p-1 text-xs text-black"
		>
			{["1", "2", "3", "4"].map((n) => (
				<a
					key={n}
					href={`?intro=${n}`}
					aria-current={n === playing}
					className="grid size-7 place-items-center rounded-full aria-[current=true]:bg-black aria-[current=true]:text-white"
				>
					{n}
				</a>
			))}
			<a href={`?intro=${playing}`} className="px-2 py-1.5">
				Replay
			</a>
		</nav>
	);
}
