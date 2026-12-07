import { NextResponse } from "next/server";
import { z } from "zod";
import { proxyAuthenticatedBackendPost } from "@/lib/ai/serverAuth";

// =============================================================================
//  POST /api/ai/content-studio/intelligence
//  Authenticated proxy to OpenIdear Express Backend (/ai/v1/content-studio/intelligence)
// =============================================================================

const RequestSchema = z.object({
  topic: z.string().trim().min(1, "topic is required").max(500, "topic is too long"),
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
    "/ai/v1/content-studio/intelligence",
    parseResult.data
  );
}
