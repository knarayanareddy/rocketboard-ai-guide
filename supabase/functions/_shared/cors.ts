/**
 * _shared/cors.ts
 * Centralized CORS management.
 */

export function parseAllowedOrigins() {
  const env = Deno.env.get("ALLOWED_ORIGINS") ||
    "http://localhost:5173,http://localhost:8080,http://127.0.0.1:5173,http://127.0.0.1:8080";
  return env.split(",").map((o) => o.trim().replace(/\/$/, ""));
}

export function isLocalOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname.startsWith("192.168.") ||
      url.hostname.startsWith("10.")
    );
  } catch (_e) {
    return false;
  }
}

export function isLovableOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (
      url.hostname.endsWith(".lovableproject.com") ||
      url.hostname.endsWith(".lovable.app") ||
      url.hostname.endsWith(".lovable.dev") ||
      url.hostname.endsWith(".id-preview--lovable.app") ||
      url.hostname === "lovable.app"
    );
  } catch (_e) {
    return false;
  }
}

export function buildCorsHeaders(req: Request, allowedOrigins: string[]) {
  const origin = req.headers.get("Origin")?.replace(/\/$/, "");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, mcp-session-id, x-rocketboard-internal, x-supabase-auth, preferred_timezone",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE",
    "Access-Control-Max-Age": "86400", // 24 hours
    "Vary": "Origin",
  };

  const isStrict = Deno.env.get("STRICT_CORS") === "true";
  // Lovable platform origins (*.lovable.app, *.lovableproject.com, *.lovable.dev) are
  // only trusted when explicitly opted in via ALLOW_LOVABLE_ORIGINS=true.
  // Set it to keep the legacy Lovable preview origins working; otherwise use ALLOWED_ORIGINS.
  const allowLovableOrigins = Deno.env.get("ALLOW_LOVABLE_ORIGINS") === "true";
  const rawOrigin = req.headers.get("Origin");

  if (rawOrigin) {
    if (origin && allowedOrigins.includes(origin)) {
      headers["Access-Control-Allow-Origin"] = rawOrigin;
    } else if (allowLovableOrigins && origin && isLovableOrigin(origin)) {
      // Lovable platform origins (opt-in via ALLOW_LOVABLE_ORIGINS=true)
      headers["Access-Control-Allow-Origin"] = rawOrigin;
    } else if (!isStrict && origin && isLocalOrigin(origin)) {
      // Automatically allow local origins in non-strict mode
      headers["Access-Control-Allow-Origin"] = rawOrigin;
    } else {
      console.warn(
        `[CORS] Rejected unlisted origin: ${rawOrigin} (Strict: ${isStrict})`,
      );
    }
  }

  return headers;
}

export function handleCorsPreflight(req: Request, allowedOrigins: string[]) {
  if (req.method === "OPTIONS") {
    const headers = buildCorsHeaders(req, allowedOrigins);
    return new Response(null, {
      status: 204,
      headers,
    });
  }
  return null;
}
