type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type PostMark = { type: string; attrs?: Record<string, Json> };

export type PostNode = {
	type: string;
	text?: string;
	content?: PostNode[];
	attrs?: Record<string, Json>;
	marks?: PostMark[];
};

export type PostDoc = { type: "doc"; content?: PostNode[] };

export const EMPTY_DOC: PostDoc = { type: "doc", content: [] };

const BLOCKS = new Set([
	"paragraph",
	"heading",
	"blockquote",
	"listItem",
	"codeBlock",
	"photos",
]);

export function docText(doc: PostDoc | null | undefined): string {
	const out: string[] = [];

	const walk = (node: PostNode) => {
		if (typeof node.text === "string") out.push(node.text);
		for (const child of node.content ?? []) walk(child);
		if (BLOCKS.has(node.type)) out.push("\n");
	};

	walk(doc ?? EMPTY_DOC);

	return out
		.join("")
		.replace(/\n{2,}/g, "\n")
		.trim();
}

export function excerpt(doc: PostDoc | null | undefined, max = 160): string {
	const text = docText(doc).replace(/\n/g, " ").replace(/\s+/g, " ").trim();
	if (text.length <= max) return text;
	const cut = text.slice(0, max);
	const space = cut.lastIndexOf(" ");
	return `${(space > 40 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
