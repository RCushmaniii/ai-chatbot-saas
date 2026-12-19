import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import { postRequestBodySchema } from "@/app/(chat)/api/chat/schema";
import { MAX_LIST_ITEMS, stringList, stringMap } from "@/lib/validation";

const HUGE = 200_000;
const ID = "c051ab50-0000-4000-a000-000000000002";

function issueCount(schema: z.ZodType, value: unknown): number {
	const result = schema.safeParse(value);
	assert.equal(result.success, false);
	return result.error?.issues.length ?? 0;
}

/**
 * GHSA-mrhx-c7xc-m3w5: one issue per bad element exhausts memory. An oversized
 * body must be refused with a single issue, not one per element.
 */
describe("oversized request bodies are refused without checking each element", () => {
	test("a huge list gives one issue", () => {
		assert.equal(issueCount(stringList(), Array(HUGE).fill(0)), 1);
	});

	test("a huge key-value object gives one issue", () => {
		const huge = Object.fromEntries(
			Array.from({ length: HUGE }, (_, i) => [i, 0]),
		);
		assert.equal(issueCount(stringMap(), huge), 1);
	});

	test("a chat message with a huge parts list gives one issue", () => {
		const body = {
			id: ID,
			message: { id: ID, role: "user", parts: Array(HUGE).fill({}) },
			selectedChatModel: "chat-model",
			selectedVisibilityType: "private",
		};
		assert.equal(issueCount(postRequestBodySchema, body), 1);
	});
});

describe("normal request bodies still pass", () => {
	test("lists up to the limit", () => {
		const list = Array(MAX_LIST_ITEMS).fill("tag");
		assert.deepEqual(stringList().parse(list), list);
	});

	test("string maps keep their values and refuse other types", () => {
		assert.deepEqual(stringMap().parse({ city: "Guadalajara" }), {
			city: "Guadalajara",
		});
		assert.equal(stringMap().safeParse({ city: 1 }).success, false);
		assert.equal(stringMap().safeParse(["a"]).success, false);
		assert.equal(stringMap().safeParse(null).success, false);
	});

	test("a text message", () => {
		const result = postRequestBodySchema.safeParse({
			id: ID,
			message: {
				id: ID,
				role: "user",
				parts: [{ type: "text", text: "Hola" }],
			},
			selectedChatModel: "chat-model",
			selectedVisibilityType: "private",
		});
		assert.equal(result.success, true);
	});

	test("ids zod 4's stricter uuid() would refuse", () => {
		const id = "00000000-0000-0000-0000-0000000000bb";
		assert.equal(z.string().uuid().safeParse(id).success, false);
		assert.equal(z.guid().safeParse(id).success, true);
	});
});
