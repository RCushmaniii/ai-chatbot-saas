import { z } from "zod";
import { MAX_MESSAGE_PARTS } from "@/lib/validation";

const textPartSchema = z.object({
	type: z.enum(["text"]),
	text: z.string().min(1).max(2000),
});

const filePartSchema = z.object({
	type: z.enum(["file"]),
	mediaType: z.enum(["image/jpeg", "image/png"]),
	name: z.string().min(1).max(100),
	url: z.string().url(),
});

const partSchema = z.union([textPartSchema, filePartSchema]);

export const postRequestBodySchema = z.object({
	id: z.guid(),
	message: z.object({
		id: z.guid(),
		role: z.enum(["user"]),
		parts: z.array(partSchema).max(MAX_MESSAGE_PARTS),
	}),
	selectedChatModel: z.enum([
		"chat-model-mini",
		"chat-model",
		"chat-model-reasoning",
	]),
	selectedVisibilityType: z.enum(["public", "private"]),
});

export type PostRequestBody = z.infer<typeof postRequestBodySchema>;
