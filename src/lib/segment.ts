export const SEGMENTS = ["network", "student"] as const;

export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_LABEL: Record<Segment, string> = {
	network: "Network",
	student: "Student",
};
