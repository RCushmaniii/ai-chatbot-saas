import { z } from "zod";

/**
 * Size limits for request bodies (GHSA-mrhx-c7xc-m3w5).
 *
 * zod records one issue for every bad element, with no limit of its own, so a
 * single 4 MB body holding a huge array or object can use over 1 GB of memory.
 * The patched zod (4.6.6+) stops early ONLY when the array has a `.max()`.
 * Upgrading alone clears the alert and leaves the hole open.
 *
 * Every array in a request schema therefore needs `.max()`, and every
 * key-value object with typed values needs `stringMap()`, because z.record()
 * has no size limit at all.
 */
export const MAX_LIST_ITEMS = 500;
export const MAX_MAP_KEYS = 200;
export const MAX_MESSAGE_PARTS = 50;

/** A list of strings, capped before its elements are checked. */
export const stringList = () => z.array(z.string()).max(MAX_LIST_ITEMS);

function isSmallObject(value: unknown): value is Record<string, unknown> {
	return (
		typeof value === "object" &&
		value !== null &&
		!Array.isArray(value) &&
		Object.keys(value).length <= MAX_MAP_KEYS
	);
}

/** String keys to string values, with the key count checked first. */
export const stringMap = () =>
	z
		.custom<Record<string, unknown>>(
			isSmallObject,
			`Expected an object with at most ${MAX_MAP_KEYS} keys`,
		)
		.pipe(z.record(z.string(), z.string()));
