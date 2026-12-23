import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import {
  redactSensitiveError,
  validateSafeImageUrl,
  verifyServerAuth,
} from "@/lib/ai/serverAuth";

// ═══════════════════════════════════════════════════════════════════
//  POST /api/ai/media-metadata
//  Generate alt text, description, and tags for an image via Gemini
//  Protected by Express JWT verification + SSRF-safe HTTPS image fetch
// ═══════════════════════════════════════════════════════════════════

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const SYSTEM_PROMPT = `You are an accessibility and SEO expert analyzing images for a content platform.

Given an image, generate:
1. **altText**: A concise, descriptive alt text (max 125 characters) following WCAG 2.1 guidelines. Describe what the image shows, not what it is. Never start with "Image of" or "Picture of".
2. **description**: A detailed description (1-2 sentences) useful for content creators to remember what this image is about and where to use it.
3. **tags**: 3-8 relevant tags (lowercase, no spaces, use hyphens for multi-word). Include both descriptive tags (what's in the image) and usage tags (where it might be used: cover, thumbnail, banner, diagram, screenshot, etc.)

Respond ONLY with valid JSON in this exact format:
{
  "altText": "...",
  "description": "...",
  "tags": ["tag1", "tag2", "tag3"]
}`;

export async function POST(request: Request) {
  try {
    const auth = await verifyServerAuth(request);
    if (!auth.ok) {
      return auth.response;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "AI metadata service is not configured" },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const urlValidation = validateSafeImageUrl(body?.imageUrl);
    if (!urlValidation.ok) {
      return NextResponse.json(
        { error: urlValidation.error },
        { status: 400 }
      );
    }

    // Fetch the image with redirect disabled and a 10s timeout
    const imageResponse = await fetch(urlValidation.url.toString(), {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!imageResponse.ok) {
      return NextResponse.json(
        { error: "Failed to fetch image from URL" },
        { status: 400 }
      );
    }

    const contentType = (imageResponse.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      return NextResponse.json(
        { error: "URL did not return a valid image content type" },
        { status: 400 }
      );
    }

    const contentLengthHeader = imageResponse.headers.get("content-length");
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds maximum allowed size of 10MB" },
        { status: 413 }
      );
    }

    const imageBuffer = await imageResponse.arrayBuffer();
    if (imageBuffer.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds maximum allowed size of 10MB" },
        { status: 413 }
      );
    }

    const base64Image = Buffer.from(imageBuffer).toString("base64");
    const genAI = new GoogleGenerativeAI(apiKey.trim());
    const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite" });

    const result = await model.generateContent([
      SYSTEM_PROMPT,
      {
        inlineData: {
          data: base64Image,
          mimeType: contentType,
        },
      },
    ]);

    const text = result.response.text();

    // Parse JSON — handle potential markdown code fence or prose wrapping
    const stripped = text
      .replace(/```json\n?/gi, "")
      .replace(/```\n?/g, "")
      .trim();
    const jsonMatch = stripped.match(/\{[\s\S]*\}/);
    const jsonStr = jsonMatch ? jsonMatch[0] : stripped;

    let metadata: { altText?: unknown; description?: unknown; tags?: unknown };
    try {
      metadata = JSON.parse(jsonStr);
    } catch {
      return NextResponse.json(
        { error: "AI returned malformed metadata response" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        altText: typeof metadata.altText === "string" ? metadata.altText : "",
        description:
          typeof metadata.description === "string" ? metadata.description : "",
        tags: Array.isArray(metadata.tags)
          ? metadata.tags.filter((t): t is string => typeof t === "string")
          : [],
        model: "gemini-3.5-flash-lite",
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error: unknown) {
    console.error("AI media metadata error:", redactSensitiveError(error));
    return NextResponse.json(
      { error: "Failed to generate image metadata" },
      { status: 500 }
    );
  }
}
