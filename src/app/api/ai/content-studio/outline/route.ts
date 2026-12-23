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
  targetAudience: z
    .array(
      z
        .string()
        .trim()
        .min(1, "targetAudience entry must be a non-empty string")
        .max(200, "targetAudience entry exceeds 200 characters")
    )
    .min(1, "targetAudience must contain at least 1 item")
    .max(20, "targetAudience exceeds maximum of 20 items"),
  tone: z.string().trim().min(1).max(200),
  length: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(200),
  objective: z.string().trim().min(1).max(500),
  format: z.string().trim().max(100).optional(),
  authorInput: z.string().max(4000).optional(),
  angle: z
    .object({
      reader: z.string().max(500).optional(),
      question: z.string().max(500).optional(),
      opinion: z.string().max(500).optional(),
      surprise: z.string().max(500).optional(),
    })
    .optional(),
});

const RequestSchema = z.object({
  idea: IdeaSchema,
  contentBrief: ContentBriefSchema,
  language: z.enum(["en", "vi"]).optional(),
  locale: z.enum(["en", "vi"]).optional(),
  brandVoiceId: z.string().trim().min(1).max(120).optional(),
  brandVoice: z.record(z.string(), z.unknown()).optional(),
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
