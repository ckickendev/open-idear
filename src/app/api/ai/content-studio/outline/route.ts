import { NextResponse } from "next/server";
import { z } from "zod";
import { proxyAuthenticatedBackendPost } from "@/lib/ai/serverAuth";

// =============================================================================
//  POST /api/ai/content-studio/outline
//  Authenticated proxy to OpenIdear Express Backend (/ai/v1/content-studio/outline)
// =============================================================================

const IdeaSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().trim().min(1, "title is required").max(500),
  hook: z.string().max(2000).optional().default(""),
  contentType: z.string().max(100).optional().default("guide"),
  category: z.string().max(120).optional().default("Technology"),
  targetAudience: z.string().max(500).optional().default(""),
  difficulty: z.string().max(100).optional().default("intermediate"),
  searchIntent: z.string().max(100).optional().default("informational"),
  keywords: z.array(z.string().max(100)).max(50).default([]),
});

const ContentBriefSchema = z.object({
  targetAudience: z.union([
    z.array(z.string().max(200)).min(1).max(20),
    z.string().trim().min(1).max(2000),
  ]),
  tone: z.string().min(1).max(200),
  length: z.string().min(1).max(200),
  category: z.string().min(1).max(200),
  objective: z.string().min(1).max(500),
});

const RequestSchema = z.object({
  idea: IdeaSchema,
  contentBrief: ContentBriefSchema,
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
    "/ai/v1/content-studio/outline",
    parseResult.data
  );
}
