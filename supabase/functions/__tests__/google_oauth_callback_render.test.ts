import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  errorPage,
  escapeHtml,
  isValidOAuthState,
  jsonForScript,
  successPage,
} from "../google-oauth-callback/render.ts";

/**
 * Security Test: google-oauth-callback HTML rendering.
 *
 * Verifies that user-controlled values (Google `error`, email, Google error text)
 * are escaped and can never inject HTML or break out of the postMessage script,
 * and that postMessage never targets the wildcard origin.
 */
Deno.test("escapeHtml neutralizes HTML special characters", () => {
  assertEquals(
    escapeHtml(`<img src=x onerror="alert('x')">&`),
    "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;",
  );
  assertEquals(escapeHtml(undefined), "");
});

Deno.test("jsonForScript cannot terminate a script block", () => {
  const out = jsonForScript("</script><script>alert(1)</script>");
  assertEquals(out.includes("</script>"), false);
  assertEquals(out.includes("<"), false);
  assert(out.includes("\\u003c/script\\u003e"));
  assertEquals(jsonForScript("a&b"), "\"a\\u0026b\"");
});

Deno.test("isValidOAuthState accepts UUIDs only", () => {
  assert(isValidOAuthState("3f1b8c2e-9a4d-4f0e-b7c1-2d5e6f7a8b9c"));
  assert(!isValidOAuthState(""));
  assert(!isValidOAuthState(null));
  assert(!isValidOAuthState("not-a-uuid"));
  assert(!isValidOAuthState("3f1b8c2e-9a4d-4f0e-b7c1-2d5e6f7a8b9c' OR 1=1"));
});

Deno.test("successPage escapes the email in HTML and script", () => {
  const html = successPage(
    `</script><img src=x onerror=alert(1)>@evil.test`,
    ["https://app.example.com"],
  );

  // Only the single legitimate closing script tag may remain.
  assertEquals(html.split("</script>").length - 1, 1);
  assertEquals(html.includes("<img"), false);
  assertStringIncludes(html, "&lt;/script&gt;&lt;img");
  // Payload inside the script is unicode-escaped.
  assertStringIncludes(html, "\\u003c/script\\u003e");
  // Allowed origin list is embedded for the opener-origin match.
  assertStringIncludes(html, '["https://app.example.com"]');
  assertStringIncludes(html, "target");
});

Deno.test("errorPage escapes the error message in HTML and script", () => {
  const html = errorPage(
    `Google denied access: <script>alert(document.domain)</script>`,
    ["https://app.example.com"],
  );

  assertEquals(html.split("</script>").length - 1, 1);
  assertEquals(html.includes("<script>alert"), false);
  assertStringIncludes(html, "&lt;script&gt;alert(document.domain)&lt;/script&gt;");
  assertStringIncludes(html, "\\u003cscript\\u003ealert");
});

Deno.test("postMessage never uses the wildcard origin", () => {
  for (const html of [
    successPage("user@example.com", ["https://app.example.com"]),
    errorPage("boom", ["https://app.example.com"]),
    successPage("user@example.com"),
    errorPage("boom"),
  ]) {
    assertEquals(html.includes("postMessage("), true);
    assertEquals(/postMessage\([^)]*['"]\*['"]/.test(html), false);
    assertEquals(html.includes(", '*')"), false);
    assertEquals(html.includes(', "*")'), false);
  }
});

Deno.test("postMessage script requires an allowed origin", () => {
  const html = errorPage("boom", []);
  assertStringIncludes(html, "var allowed = []");
  assertStringIncludes(html, "if (window.opener && target)");
});
