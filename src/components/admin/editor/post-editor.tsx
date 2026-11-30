import type { PostDoc } from "@/lib/post-doc";
import { cn } from "@/lib/utils";
import DragHandle from "@tiptap/extension-drag-handle-react";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { GripVertical } from "lucide-react";
import { useRef } from "react";
import { Photos } from "./photos";
import { SelectionMenu } from "./selection-menu";
import { SlashMenu } from "./slash-menu";

export function PostEditor({
	doc,
	onChange,
	className,
}: {
	doc: PostDoc;
	onChange: (doc: PostDoc) => void;
	className?: string;
}) {
	const latest = useRef(onChange);
	latest.current = onChange;

	const editor = useEditor({
		extensions: [
			StarterKit.configure({
				heading: { levels: [1, 2, 3, 4] },
				link: {
					openOnClick: false,
					autolink: true,
					HTMLAttributes: { class: "link-static" },
				},
			}),
			TextStyle,
			Color,
			TaskList,
			TaskItem.configure({ nested: true }),
			Photos,
		],
		content: doc,
		editorProps: {
			attributes: {
				class: cn(
					"post-prose max-w-none outline-none",
					"[&_li[data-type=taskItem]>label]:mt-[0.42rem] [&_li[data-type=taskItem]>label]:flex [&_li[data-type=taskItem]>label]:shrink-0",
					"[&_li[data-type=taskItem]_input]:size-[0.95rem] [&_li[data-type=taskItem]_input]:cursor-pointer [&_li[data-type=taskItem]_input]:accent-primary",
				),
			},
		},
		onUpdate: ({ editor }) => latest.current(editor.getJSON() as PostDoc),
	});

	if (!editor) return null;

	return (
		<div className={cn("relative text-foreground", className)}>
			<DragHandle editor={editor}>
				<div className="flex h-[1.859rem] w-5 cursor-grab items-center justify-center text-muted-foreground/50 hover:text-foreground active:cursor-grabbing">
					<GripVertical className="h-4 w-4" />
				</div>
			</DragHandle>

			<SelectionMenu editor={editor} />

			<SlashMenu editor={editor} />

			<EditorContent editor={editor} />
		</div>
	);
}
