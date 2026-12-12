import { NextResponse } from "next/server";

const MAX_URL_LENGTH = 2048;

export function getBackendUrl(): string {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:5001"
  ).replace(/\/+$/, "");
}

export function redactSensitiveError(input: unknown, fallback = "An unexpected error occurred"): string {
  const raw =
    typeof input === "string"
      ? input
      : input instanceof Error
        ? input.message
        : fallback;
  if (!raw || typeof raw !== "string") return fallback;

  const redacted = raw
    .replace(/(mongodb(?:\+srv)?:\/\/)([^@\s/]+)@/gi, "$1[REDACTED]@")
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret|password)=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[REDACTED]")
    .replace(/((?:x-goog-api-key|AccessKey|Authorization|GEMINI_API_KEY|OPENAI_API_KEY|SECRET_KEY)["']?\s*[:=]\s*["']?)[^"',\s}\]]+/gi, "$1[REDACTED]")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_API_KEY]");

  return redacted.split("\n")[0].trim() || fallback;
}

export function extractAuthToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    const match = authHeader.trim().match(/^Bearer\s+([^\s]+)$/i);
    if (match && match[1]) {
      return match[1];
    }
  }

  const cookieHeader = request.headers.get("cookie");
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)(?:access_token|token)=([^;]*)/);
    if (match && match[1]) {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return match[1];
      }
    }
  }

  return null;
}

export async function verifyServerAuth(
  request: Request
): Promise<{ ok: true; authHeader: string } | { ok: false; response: NextResponse }> {
  const token = extractAuthToken(request);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  const authHeader = `Bearer ${token}`;
  const backendUrl = getBackendUrl();

  try {
    const res = await fetch(`${backendUrl}/ai/v1/features`, {
      method: "GET",
      headers: {
        Authorization: authHeader,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const status = res.status === 403 ? 403 : 401;
      return {
        ok: false,
        response: NextResponse.json(
          { error: status === 403 ? "Forbidden" : "Invalid or expired authentication token" },
          { status }
        ),
      };
    }

    return { ok: true, authHeader };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication service unavailable" },
        { status: 503 }
      ),
    };
  }
}

export async function proxyAuthenticatedBackendPost(
  request: Request,
  backendPath: string,
  payload: Record<string, unknown>
): Promise<NextResponse> {
  const token = extractAuthToken(request);
  if (!token) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const backendUrl = getBackendUrl();
  const locale = request.headers.get("x-locale");

  try {
    const backendRes = await fetch(`${backendUrl}${backendPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(locale ? { "x-locale": locale } : {}),
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const data = await backendRes.json().catch(() => null);

    if (!backendRes.ok) {
      const safeError = redactSensitiveError(
        data?.error || data?.message,
        "Backend AI request failed"
      );
      return NextResponse.json(
        { error: safeError },
        { status: backendRes.status }
      );
    }

    return NextResponse.json(data, { status: backendRes.status });
  } catch (error: unknown) {
    console.error(`[Proxy ${backendPath}] Backend error:`, redactSensitiveError(error));
    return NextResponse.json(
      { error: "AI backend service is currently unavailable" },
      { status: 503 }
    );
  }
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "metadata.google.internal"
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  // IPv6 loopback / ULA / link-local / IPv4-mapped
  if (
    lower === "::1" ||
    lower === "::" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80:") ||
    lower.startsWith("::ffff:")
  ) {
    return true;
  }

  return false;
}

export function validateSafeImageUrl(rawUrl: unknown): { ok: true; url: URL } | { ok: false; error: string } {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return { ok: false, error: "imageUrl is required" };
  }
  if (rawUrl.length > MAX_URL_LENGTH) {
    return { ok: false, error: "imageUrl exceeds maximum allowed length" };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Invalid imageUrl format" };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only HTTPS image URLs are allowed" };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Credentials in imageUrl are not allowed" };
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return { ok: false, error: "Image URL host is not allowed" };
  }

  return { ok: true, url: parsed };
}
