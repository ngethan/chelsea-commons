import { parsePhotos } from "@/lib/photos";
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { PhotosView } from "./photos-view";

export const Photos = Node.create({
	name: "photos",
	group: "block",
	atom: true,
	draggable: true,

	addAttributes() {
		return {
			photos: {
				default: [] as unknown,
				parseHTML: (element) => {
					try {
						return parsePhotos(
							JSON.parse(element.getAttribute("data-photos") ?? "[]"),
						);
					} catch {
						return [];
					}
				},
				renderHTML: (attributes) => ({
					"data-photos": JSON.stringify(parsePhotos(attributes.photos)),
				}),
			},
		};
	},

	parseHTML() {
		return [{ tag: "div[data-photos]" }];
	},

	renderHTML({ HTMLAttributes }) {
		return ["div", mergeAttributes(HTMLAttributes)];
	},

	addNodeView() {
		return ReactNodeViewRenderer(PhotosView);
	},
});
