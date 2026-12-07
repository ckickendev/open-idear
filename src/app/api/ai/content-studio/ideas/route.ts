import { NextResponse } from "next/server";
import { z } from "zod";
import { proxyAuthenticatedBackendPost } from "@/lib/ai/serverAuth";

// =============================================================================
//  POST /api/ai/content-studio/ideas
//  Authenticated proxy to OpenIdear Express Backend (/ai/v1/content-studio/ideas)
// =============================================================================

const RequestSchema = z.object({
  topic: z.string().trim().min(1, "topic is required").max(500, "topic is too long"),
  contentGoal: z
    .enum(["seo", "educational", "thought_leadership", "product", "news"])
    .default("seo"),
  numberOfIdeas: z.number().int().min(1).max(20).default(10),
  existingCategories: z.array(z.string().max(120)).max(100).optional(),
  language: z.enum(["en", "vi"]).optional(),
  locale: z.enum(["en", "vi"]).optional(),
});

export async function POST(request: Request) {
  const rawBody = await request.json().catch(() => ({}));
  const parseResult = RequestSchema.safeParse(rawBody);

  if (!parseResult.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload",
        details: parseResult.error.flatten(),
      },
      { status: 400 }
    );
  }

  return proxyAuthenticatedBackendPost(
    request,
    "/ai/v1/content-studio/ideas",
    parseResult.data
  );
}
