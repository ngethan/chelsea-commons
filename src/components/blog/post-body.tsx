import {
	optimizable,
	optimized,
	parsePhotos,
	photoColumns,
} from "@/lib/photos";
import { EMPTY_DOC, type PostDoc, type PostNode } from "@/lib/post-doc";
import type React from "react";

export type Heading = { id: string; text: string; level: number };

function anchorOf(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/(^-|-$)/g, "");
}

function textOf(node: PostNode): string {
	if (typeof node.text === "string") return node.text;
	return (node.content ?? []).map(textOf).join("");
}

function withMarks(node: PostNode, children: React.ReactNode): React.ReactNode {
	if (!node.marks?.length) return children;

	return node.marks.reduceRight<React.ReactNode>((inner, mark) => {
		switch (mark.type) {
			case "bold":
				return <strong>{inner}</strong>;
			case "italic":
				return <em>{inner}</em>;
			case "strike":
				return <s>{inner}</s>;
			case "underline":
				return <u>{inner}</u>;
			case "textStyle": {
				const color = mark.attrs?.color;
				return color ? (
					<span style={{ color: String(color) }}>{inner}</span>
				) : (
					inner
				);
			}
			case "code":
				return <code>{inner}</code>;
			case "link": {
				const href = String(mark.attrs?.href ?? "");
				const external = /^https?:\/\//.test(href);
				return (
					<a
						href={href}
						className="link-static"
						{...(external
							? { target: "_blank", rel: "noopener noreferrer" }
							: {})}
					>
						{inner}
					</a>
				);
			}
			default:
				return inner;
		}
	}, children);
}

function PhotoGrid({ photos }: { photos: unknown }) {
	const rows = parsePhotos(photos);
	if (rows.length === 0) return null;

	return (
		<div className={`my-8 grid gap-3 ${photoColumns(rows.length)}`}>
			{rows.map((photo) => (
				<img
					key={photo.src}
					src={optimized(photo.src, 1080)}
					{...(optimizable(photo.src)
						? {
								srcSet: `${optimized(photo.src, 640)} 640w, ${optimized(photo.src, 1080)} 1080w, ${optimized(photo.src, 1920)} 1920w`,
								sizes: "(max-width: 768px) 50vw, 360px",
							}
						: {})}
					alt={photo.alt}
					loading="lazy"
					className="aspect-[3/2] w-full rounded-md object-cover"
				/>
			))}
		</div>
	);
}

function children(node: PostNode): React.ReactNode {
	return (node.content ?? []).map((child, index) => (
		<Node key={`${child.type}-${index}`} node={child} />
	));
}

function Node({ node }: { node: PostNode }): React.ReactNode {
	switch (node.type) {
		case "text":
			return withMarks(node, node.text ?? "");

		case "paragraph":
			return <p>{children(node)}</p>;

		case "heading": {
			const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
			const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
			return (
				<Tag id={level <= 2 ? anchorOf(textOf(node)) : undefined}>
					{children(node)}
				</Tag>
			);
		}

		case "bulletList":
			return <ul>{children(node)}</ul>;

		case "orderedList":
			return <ol>{children(node)}</ol>;

		case "taskList":
			return <ul data-type="taskList">{children(node)}</ul>;

		case "taskItem": {
			const checked = node.attrs?.checked === true;
			return (
				<li data-type="taskItem" data-checked={checked}>
					<span
						aria-hidden="true"
						className={`mt-[0.42rem] flex size-[0.95rem] shrink-0 items-center justify-center rounded-[3px] border ${
							checked
								? "border-foreground/50 bg-foreground/50"
								: "border-foreground/30"
						}`}
					>
						{checked && (
							<svg
								viewBox="0 0 12 12"
								className="size-2.5 text-background"
								fill="none"
								stroke="currentColor"
								strokeWidth="2.5"
								strokeLinecap="round"
								strokeLinejoin="round"
							>
								<title>Done</title>
								<path d="M2.5 6.5 5 9l4.5-5.5" />
							</svg>
						)}
					</span>
					<div>{children(node)}</div>
				</li>
			);
		}

		case "listItem":
			return <li>{children(node)}</li>;

		case "blockquote":
			return <blockquote>{children(node)}</blockquote>;

		case "codeBlock":
			return (
				<pre>
					<code>{children(node)}</code>
				</pre>
			);

		case "horizontalRule":
			return <hr />;

		case "hardBreak":
			return <br />;

		case "photos":
			return <PhotoGrid photos={node.attrs?.photos} />;

		default:
			return children(node);
	}
}

export function PostBody({ doc }: { doc: PostDoc | null }) {
	return <div className="post-prose">{children(doc ?? EMPTY_DOC)}</div>;
}

export function headingsOf(doc: PostDoc | null): Heading[] {
	const out: Heading[] = [];

	const walk = (node: PostNode) => {
		if (node.type === "heading") {
			const level = Number(node.attrs?.level ?? 1);
			if (level <= 2) {
				const text = textOf(node);
				if (text) out.push({ id: anchorOf(text), text, level });
			}
		}
		for (const child of node.content ?? []) walk(child);
	};

	walk(doc ?? EMPTY_DOC);
	return out;
}
