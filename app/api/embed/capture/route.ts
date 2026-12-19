import { NextResponse } from "next/server";
import { z } from "zod";
import {
	createContact,
	createContactActivity,
	getContactByEmail,
	updateContact,
} from "@/lib/db/queries-contacts";
import {
	getWidgetConversation,
	updateWidgetConversation,
} from "@/lib/db/queries-live-chat";
import { resolveEmbedTenant } from "@/lib/embed/tenant";
import { rateLimit } from "@/lib/rate-limit";
import { stringList, stringMap } from "@/lib/validation";

const captureSchema = z.object({
	businessId: z.guid(),
	conversationId: z.guid().optional(),
	email: z.string().email().optional(),
	phone: z.string().optional(),
	name: z.string().optional(),
	tags: stringList().optional(),
	customFields: stringMap().optional(),
});

export async function POST(request: Request) {
	// Rate limit: 10 captures per minute per IP
	const rateLimitResponse = await rateLimit(request, "embed-capture", {
		maxRequests: 10,
		windowSeconds: 60,
	});
	if (rateLimitResponse) return rateLimitResponse;

	try {
		const json = await request.json();
		const data = captureSchema.parse(json);

		// Contacts are written to THIS deployment's business only. The body's
		// businessId used to be trusted as-is, so anyone could create contacts in
		// any tenant's CRM — or overwrite an existing contact's name and phone by
		// knowing their email. See lib/embed/tenant.ts.
		const tenant = resolveEmbedTenant({ businessId: data.businessId });
		if (!tenant.ok || !tenant.businessId) {
			return NextResponse.json({ error: "Unknown business" }, { status: 403 });
		}

		if (!data.email && !data.phone && !data.name) {
			return NextResponse.json(
				{ error: "At least one of email, phone, or name is required" },
				{ status: 400 },
			);
		}

		let contactId: string;

		// Check if contact already exists
		if (data.email) {
			const existing = await getContactByEmail({
				businessId: data.businessId,
				email: data.email,
			});

			if (existing) {
				// Update existing contact
				const updated = await updateContact({
					id: existing.id,
					businessId: data.businessId,
					phone: data.phone || existing.phone,
					name: data.name || existing.name,
					tags: data.tags
						? [...new Set([...(existing.tags as string[]), ...data.tags])]
						: undefined,
					customFields: data.customFields
						? {
								...(existing.customFields as Record<string, string>),
								...data.customFields,
							}
						: undefined,
				});
				contactId = updated.id;

				// Log activity
				await createContactActivity({
					contactId,
					type: "email_captured",
					description: "Contact info updated via widget",
				});
			} else {
				// Create new contact
				const newContact = await createContact({
					businessId: data.businessId,
					email: data.email,
					phone: data.phone,
					name: data.name,
					status: "engaged",
					tags: data.tags,
					customFields: data.customFields,
				});
				contactId = newContact.id;

				// Log activity
				await createContactActivity({
					contactId,
					type: "email_captured",
					description: "Contact captured via widget",
				});
			}
		} else {
			// Create new contact without email
			const newContact = await createContact({
				businessId: data.businessId,
				phone: data.phone,
				name: data.name,
				status: "new",
				tags: data.tags,
				customFields: data.customFields,
			});
			contactId = newContact.id;

			// Log activity
			await createContactActivity({
				contactId,
				type: data.phone ? "phone_captured" : "chat_started",
				description: "Contact captured via widget",
			});
		}

		// Link contact to conversation if provided
		// Only a conversation of the same business may be linked; an id from
		// another tenant is ignored rather than rewritten.
		const conversation = data.conversationId
			? await getWidgetConversation({ id: data.conversationId })
			: null;
		if (data.conversationId && conversation?.businessId === data.businessId) {
			await updateWidgetConversation({
				id: data.conversationId,
				contactId,
			});
		}

		return NextResponse.json({ contactId, success: true });
	} catch (error) {
		console.error("Error in POST /api/embed/capture:", error);
		if (error instanceof z.ZodError) {
			return NextResponse.json(
				{ error: "Invalid request body", details: error.issues },
				{ status: 400 },
			);
		}
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
