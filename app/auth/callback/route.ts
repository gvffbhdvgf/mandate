import { env } from "cloudflare:workers";
import { createSupabaseServerClient } from "../../../lib/supabase/server";
import { safeInternalPath } from "../../../lib/navigation";

function canonicalSiteOrigin(): string {
  const configured = env.MANDATE_SITE_URL;
  if (!configured) throw new Error("MANDATE_SITE_URL is not configured");
  const url = new URL(configured);
  if (url.username || url.password || (url.protocol !== "https:" && url.hostname !== "localhost")) {
    throw new Error("MANDATE_SITE_URL must be a trusted HTTPS origin");
  }
  return url.origin;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const providerError = requestUrl.searchParams.get("error");
  const next = safeInternalPath(requestUrl.searchParams.get("next"));
  const origin = canonicalSiteOrigin();
  const failureDestination = next === "/reset-password"
    ? "/forgot-password?notice=expired"
    : `/login?notice=callback&next=${encodeURIComponent(next)}`;

  if (providerError || !code) {
    console.warn("[auth.callback] Provider callback is incomplete", {
      providerErrorPresent: Boolean(providerError),
      errorCode: /^[A-Z0-9_]{1,64}$/.test(requestUrl.searchParams.get("error_code") ?? "")
        ? requestUrl.searchParams.get("error_code")
        : "unknown",
      recovery: next === "/reset-password",
    });
    return Response.redirect(new URL(failureDestination, origin), 302);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      logCallbackFailure(error);
      return Response.redirect(new URL(failureDestination, origin), 302);
    }
  } catch (cause) {
    console.error("[auth.callback] Unexpected callback failure", {
      name: cause instanceof Error ? cause.name : "unknown",
    });
    return Response.redirect(new URL(failureDestination, origin), 302);
  }

  return Response.redirect(new URL(next, origin), 302);
}

function logCallbackFailure(error: { code?: string; status?: number }) {
  console.warn("[auth.callback] Supabase code exchange failed", {
    code: error.code ?? "unknown",
    status: error.status ?? null,
  });
}
