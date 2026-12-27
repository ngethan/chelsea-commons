import { runInNewContext } from "node:vm";
import { Suspense } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { expect, it } from "vitest";
import { revealScript } from "./reveal";

// Fails if a React upgrade renames what the script relies on.
it("reveals what React has queued, without an animation frame", async () => {
	const stream = await renderToReadableStream(
		<html lang="en">
			<body>
				<Suspense>
					<p>{"long ".repeat(5000)}</p>
				</Suspense>
			</body>
		</html>,
	);
	const html = await new Response(stream).text();
	const reactScript = html.match(/<script>(\$RB=.*?)<\/script>/s)?.[1];

	const words = {};
	const page: unknown[] = [];
	const parentNode = {
		insertBefore: (node: unknown) => page.push(node),
		removeChild: () => {},
	};
	const byId: Record<string, object> = {
		"B:0": {
			parentNode,
			previousSibling: { data: "$?" },
			nextSibling: { nodeType: 8, data: "/$" },
		},
		"S:0": {
			parentNode,
			get firstChild() {
				return page.length ? null : words;
			},
		},
	};
	let arrived = () => {};
	const window: Record<string, unknown> = {
		performance,
		document: { getElementById: (id: string) => byId[id] },
		requestAnimationFrame: () => {},
		addEventListener: (_: string, listener: () => void) => {
			arrived = listener;
		},
	};
	window.self = window;
	runInNewContext(`${revealScript};${reactScript}`, window);

	expect(page).toEqual([]);
	arrived();
	expect(page).toEqual([words]);
});
