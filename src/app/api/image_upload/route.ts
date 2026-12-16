import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { verifyServerAuth } from "@/lib/ai/serverAuth";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const ALLOWED_SIGN_PARAMS = new Set([
  "timestamp",
  "folder",
  "public_id",
  "upload_preset",
  "source",
  "tags",
  "context",
  "eager",
  "transformation",
  "allowed_formats",
  "overwrite",
  "invalidate",
]);

export async function POST(request: Request) {
  const auth = await verifyServerAuth(request);
  if (!auth.ok) {
    return auth.response;
  }

  let body: { paramsToSign?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 },
    );
  }

  const rawParams = body?.paramsToSign;
  if (!rawParams || typeof rawParams !== "object" || Array.isArray(rawParams)) {
    return NextResponse.json(
      { error: "paramsToSign must be a non-empty object" },
      { status: 400 },
    );
  }

  const sanitizedParams: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(rawParams as Record<string, unknown>)) {
    if (!ALLOWED_SIGN_PARAMS.has(key)) {
      return NextResponse.json(
        { error: `Disallowed signing parameter: ${key}` },
        { status: 400 },
      );
    }
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      sanitizedParams[key] = value;
    }
  }

  if (Object.keys(sanitizedParams).length === 0) {
    return NextResponse.json(
      { error: "paramsToSign must include at least one valid parameter" },
      { status: 400 },
    );
  }

  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!apiSecret) {
    return NextResponse.json(
      { error: "Upload signing is not configured" },
      { status: 500 },
    );
  }

  const signature = cloudinary.utils.api_sign_request(
    sanitizedParams,
    apiSecret,
  );

  return NextResponse.json({ signature });
}
