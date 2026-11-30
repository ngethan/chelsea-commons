import { PocPicker } from "@/components/admin/pocs";
import { TagPicker } from "@/components/admin/tag-picker";
import { FloatingInput, FloatingSelect } from "@/components/ui/floating-field";
import { PHONE_ERROR, formatPhone, readPhone } from "@/lib/phone";
import { SEGMENTS, SEGMENT_LABEL, type Segment } from "@/lib/segment";
import {
	CONTACT_STATUSES,
	type ContactStatus,
	STATUS_LABEL,
} from "@/lib/status";

export type Draft = {
	name: string;
	email: string;
	phone: string;
	status: ContactStatus;
	segment: Segment;
	linkedinUrl: string;
	tags: string[];
	pocs: string[];
	notes: string;
};

export const EMPTY_DRAFT: Draft = {
	name: "",
	email: "",
	phone: "",
	status: "prospect",
	segment: "network",
	linkedinUrl: "",
	tags: [],
	pocs: [],
	notes: "",
};

export function draftFrom(row: {
	name: string | null;
	email: string | null;
	phone: string | null;
	phoneUnverified?: string | null;
	status: ContactStatus;
	segment: Segment;
	linkedinUrl: string | null;
	tags: string[];
	pocs: string[];
	notes: string | null;
}): Draft {
	return {
		name: row.name ?? "",
		email: row.email ?? "",
		phone: row.phone ? formatPhone(row.phone) : (row.phoneUnverified ?? ""),
		status: row.status,
		segment: row.segment,
		linkedinUrl: row.linkedinUrl ?? "",
		tags: row.tags,
		pocs: row.pocs,
		notes: row.notes ?? "",
	};
}

export function toInput(draft: Draft) {
	return {
		name: draft.name.trim() || null,
		email: draft.email.trim() || null,
		phone: draft.phone.trim() || null,
		status: draft.status,
		segment: draft.segment,
		linkedinUrl: draft.linkedinUrl.trim() || null,
		tags: draft.tags,
		pocs: draft.pocs,
		notes: draft.notes.trim() || null,
	};
}

export const phoneError = (phone: string) =>
	phone.trim() && !readPhone(phone) ? PHONE_ERROR : null;

export const same = (a: Draft, b: Draft) =>
	JSON.stringify(a) === JSON.stringify(b);

export function ContactFields({
	draft,
	onChange,
	autoFocus,
	only,
}: {
	draft: Draft;
	onChange: (next: Draft) => void;
	autoFocus?: boolean;
	only?: "contact" | "crm";
}) {
	const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
		onChange({ ...draft, [key]: value });

	return (
		<div className="grid grid-cols-2 gap-4">
			{only !== "crm" && (
				<>
					<FloatingInput
						label="Name"
						value={draft.name}
						onChange={(e) => set("name", e.target.value)}
						autoFocus={autoFocus}
					/>
					<FloatingInput
						label="Email"
						type="email"
						value={draft.email}
						onChange={(e) => set("email", e.target.value)}
					/>
					<FloatingInput
						label="Phone"
						type="tel"
						value={draft.phone}
						onChange={(e) => set("phone", e.target.value)}
						error={phoneError(draft.phone)}
					/>
					<FloatingInput
						label="LinkedIn"
						value={draft.linkedinUrl}
						onChange={(e) => set("linkedinUrl", e.target.value)}
					/>
				</>
			)}
			{only !== "contact" && (
				<>
					<FloatingSelect
						label="Segment"
						value={draft.segment}
						onChange={(value) => set("segment", value)}
						options={SEGMENTS.map((segment) => ({
							value: segment,
							label: SEGMENT_LABEL[segment],
						}))}
					/>
					<FloatingSelect
						label="Status"
						value={draft.status}
						onChange={(value) => set("status", value)}
						options={CONTACT_STATUSES.map((status) => ({
							value: status,
							label: STATUS_LABEL[status],
						}))}
					/>
					<PocPicker
						value={draft.pocs}
						onChange={(pocs) => set("pocs", pocs)}
					/>
					<TagPicker
						value={draft.tags}
						onChange={(tags) => set("tags", tags)}
					/>
				</>
			)}
		</div>
	);
}
