/**
 * Where the home page shows PhotoDepth instead of the ring. The same query is the
 * `phone` variant in rebrand.css.
 */
export const PHONE = "(max-width: 699.98px) and (orientation: portrait)";

/** Every other screen. */
export const RING = "(min-width: 699.99px), (orientation: landscape)";

/**
 * What an image is until a source matches, so neither layout's photos download
 * on the other's screens. It has to be the img's own src: Safari fetches that
 * before the img is in its picture.
 */
export const BLANK =
	"data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
