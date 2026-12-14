import { requireAdmin } from "@/lib/auth";
import { saveMicrosoft, withMailboxLock } from "@/lib/mailbox";
import { exchangeMicrosoftCode, microsoftProfile, openOauthState } from "@/lib/microsoft";

export const dynamic = "force-dynamic";

function finish(location: string) {
  const headers = new Headers({ Location: location });
  const parts = ["crm_ms_oauth=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  headers.append("Set-Cookie", parts.join("; "));
  return new Response(null, { status: 303, headers });
}

export async function GET(req: Request) {
  await requireAdmin();
  const url = new URL(req.url);
  if (url.searchParams.get("admin_consent") === "True")
    return finish("/settings?email=microsoft&reason=consent");
  const error = url.searchParams.get("error");
  if (error === "access_denied" || error === "consent_required")
    return finish("/settings?email=microsoft&reason=denied");
  if (error) return finish("/settings?email=microsoft&reason=token");
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const sealed = /(?:^|;\s*)crm_ms_oauth=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1] || "";
  const saved = openOauthState(decodeURIComponent(sealed));
  if (!saved || saved.state !== state || !code)
    return finish("/settings?email=microsoft&reason=state");
  const tokens = await exchangeMicrosoftCode({ code, verifier: saved.verifier });
  if (!tokens.ok || !tokens.refreshToken)
    return finish("/settings?email=microsoft&reason=token");
  const profile = await microsoftProfile(tokens.accessToken);
  if (!profile) return finish("/settings?email=microsoft&reason=profile");
  try {
    await withMailboxLock(() => {
      saveMicrosoft({
        email: profile.email,
        fromName: profile.name,
        refreshToken: tokens.refreshToken,
        accessToken: tokens.accessToken,
        expiresIn: tokens.expiresIn,
      });
    });
  } catch {
    return finish("/settings?email=microsoft&reason=key");
  }
  return finish("/settings?email=connected");
}
