import { requireAdmin } from "@/lib/auth";
import { encryptionReady } from "@/lib/secret-box";
import {
  createPkce,
  microsoftAuthorizeUrl,
  microsoftConfigured,
  sealOauthState,
} from "@/lib/microsoft";

export const dynamic = "force-dynamic";

function redirectTo(location: string, cookie?: string) {
  const headers = new Headers({ Location: location });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

function oauthCookie(value: string, maxAge: number) {
  const parts = [
    "crm_ms_oauth=" + value,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=" + maxAge,
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export async function GET() {
  await requireAdmin();
  if (!encryptionReady())
    return redirectTo("/settings?email=microsoft&reason=key");
  if (!microsoftConfigured() || (process.env.SESSION_SECRET || "").length < 32)
    return redirectTo("/settings?email=microsoft&reason=config");
  const pkce = createPkce();
  const sealed = sealOauthState({
    state: pkce.state,
    verifier: pkce.verifier,
    exp: Date.now() + 10 * 60 * 1000,
  });
  if (!sealed) return redirectTo("/settings?email=microsoft&reason=config");
  return redirectTo(microsoftAuthorizeUrl(pkce), oauthCookie(sealed, 600));
}
