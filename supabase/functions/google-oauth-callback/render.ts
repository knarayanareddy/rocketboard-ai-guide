/**
 * render.ts
 * Pure HTML rendering helpers for the google-oauth-callback Edge Function.
 * Kept free of Deno.serve / DB access so they can be unit-tested with `deno test`.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** OAuth `state` must be the Supabase user id (UUID). Reject anything else. */
export function isValidOAuthState(state: string | null | undefined): state is string {
  return typeof state === "string" && UUID_RE.test(state);
}

/** Escape a value for safe interpolation into HTML text or attributes. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** JSON.stringify output that is safe to embed inside a <script> block. */
export function jsonForScript(value: unknown): string {
  return (JSON.stringify(value ?? null) ?? "null")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Build the script that notifies the opener window.
 * The message is only posted to an origin from `allowedOrigins`
 * (the opener's origin when it is on the list, or the sole listed origin).
 * Never posts to "*".
 */
function parentNotifyScript(
  type: "GOOGLE_OAUTH_SUCCESS" | "GOOGLE_OAUTH_ERROR",
  field: "email" | "error",
  value: string,
  allowedOrigins: string[],
  closeDelayMs: number,
): string {
  const origins = allowedOrigins
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  // type / field are internal literals; value and origin list are escaped.
  return `<script>
    (function () {
      var allowed = ${jsonForScript(origins)};
      var target = null;
      try {
        var ref = document.referrer ? new URL(document.referrer).origin : null;
        if (ref && allowed.indexOf(ref) !== -1) target = ref;
      } catch (e) { /* ignore malformed referrer */ }
      if (!target && allowed.length === 1) target = allowed[0];
      if (window.opener && target) {
        window.opener.postMessage({ type: '${type}', ${field}: ${jsonForScript(value)} }, target);
      }
      setTimeout(function () { window.close(); }, ${closeDelayMs});
    })();
  </script>`;
}

// HTML page returned after OAuth completes — closes the popup and signals the parent
export function successPage(email: string, allowedOrigins: string[] = []): string {
  return `<!DOCTYPE html>
<html>
<head><title>Connected</title></head>
<body style="font-family:sans-serif;text-align:center;padding:40px;background:#0a0a0a;color:#fff;">
  <h2>✅ Google Drive Connected</h2>
  <p>Connected as <strong>${escapeHtml(email)}</strong></p>
  <p>This window will close automatically...</p>
  ${parentNotifyScript("GOOGLE_OAUTH_SUCCESS", "email", email, allowedOrigins, 1500)}
</body>
</html>`;
}

export function errorPage(message: string, allowedOrigins: string[] = []): string {
  return `<!DOCTYPE html>
<html>
<head><title>Error</title></head>
<body style="font-family:sans-serif;text-align:center;padding:40px;background:#0a0a0a;color:#fff;">
  <h2>❌ Connection Failed</h2>
  <p>${escapeHtml(message)}</p>
  ${parentNotifyScript("GOOGLE_OAUTH_ERROR", "error", message, allowedOrigins, 3000)}
</body>
</html>`;
}
