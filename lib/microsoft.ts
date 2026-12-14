import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

type Outbound = {
  to: string;
  subject: string;
  text: string;
  attachment?: { name: string; bytes: Buffer };
};

export const businessMailbox = "info@cleaninglagrange.com";
export const microsoftScopes = "offline_access Mail.Send User.Read";
export const microsoftAuthority = "https://login.microsoftonline.com/organizations";

export function microsoftConfigured() {
  return Boolean(
    process.env.MS_CLIENT_ID &&
      process.env.MS_CLIENT_SECRET &&
      process.env.MS_REDIRECT_URI,
  );
}

export function createPkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(16).toString("base64url");
  return { verifier, challenge, state };
}

export function microsoftAuthorizeUrl(input: { state: string; challenge: string }) {
  const url = new URL(microsoftAuthority + "/oauth2/v2.0/authorize");
  url.searchParams.set("client_id", process.env.MS_CLIENT_ID || "");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", process.env.MS_REDIRECT_URI || "");
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", microsoftScopes);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.href;
}

export function sealOauthState(payload: { state: string; verifier: string; exp: number }) {
  const key = process.env.SESSION_SECRET || "";
  if (key.length < 32) return "";
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", key).update(body).digest("base64url");
  return body + "." + mac;
}

export function openOauthState(sealed: string) {
  const key = process.env.SESSION_SECRET || "";
  if (key.length < 32 || !sealed.includes(".")) return null;
  const body = sealed.slice(0, sealed.lastIndexOf("."));
  const mac = sealed.slice(sealed.lastIndexOf(".") + 1);
  const expected = createHmac("sha256", key).update(body).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      state?: string;
      verifier?: string;
      exp?: number;
    };
    if (!parsed.state || !parsed.verifier || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Date.now()) return null;
    return { state: parsed.state, verifier: parsed.verifier, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function graphSendBody(message: Outbound) {
  const mail: {
    subject: string;
    body: { contentType: "Text"; content: string };
    toRecipients: { emailAddress: { address: string } }[];
    attachments?: {
      "@odata.type": string;
      name: string;
      contentType: string;
      contentBytes: string;
    }[];
  } = {
    subject: message.subject,
    body: { contentType: "Text", content: message.text },
    toRecipients: [{ emailAddress: { address: message.to } }],
  };
  if (message.attachment) {
    mail.attachments = [
      {
        "@odata.type": "#microsoft.graph.fileAttachment",
        name: message.attachment.name,
        contentType: "application/pdf",
        contentBytes: message.attachment.bytes.toString("base64"),
      },
    ];
  }
  return { message: mail, saveToSentItems: true };
}

type TokenResult =
  | { ok: true; accessToken: string; refreshToken: string; expiresIn: number }
  | { ok: false; reauth: boolean };

function tokenEndpoint() {
  return microsoftAuthority + "/oauth2/v2.0/token";
}

async function readToken(res: Response, fallbackRefresh: string): Promise<TokenResult> {
  const text = await res.text();
  if (!res.ok) return { ok: false, reauth: res.status === 400 || res.status === 401 };
  try {
    const json = JSON.parse(text) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!json.access_token) return { ok: false, reauth: true };
    return {
      ok: true,
      accessToken: json.access_token,
      refreshToken: json.refresh_token || fallbackRefresh,
      expiresIn: Number(json.expires_in) || 3600,
    };
  } catch {
    return { ok: false, reauth: true };
  }
}

export async function exchangeMicrosoftCode(input: { code: string; verifier: string }) {
  const body = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID || "",
    client_secret: process.env.MS_CLIENT_SECRET || "",
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: process.env.MS_REDIRECT_URI || "",
    code_verifier: input.verifier,
    scope: microsoftScopes,
  });
  const res = await fetch(tokenEndpoint(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20000),
  });
  return readToken(res, "");
}

export async function refreshMicrosoftToken(refreshToken: string) {
  const body = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID || "",
    client_secret: process.env.MS_CLIENT_SECRET || "",
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    scope: microsoftScopes,
  });
  const res = await fetch(tokenEndpoint(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20000),
  });
  return readToken(res, refreshToken);
}

export async function microsoftProfile(accessToken: string) {
  const res = await fetch(
    "https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName",
    {
      headers: { Authorization: "Bearer " + accessToken },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    displayName?: string;
    mail?: string;
    userPrincipalName?: string;
  };
  const email = String(json.mail || json.userPrincipalName || "");
  if (!email.includes("@")) return null;
  return { email, name: String(json.displayName || email) };
}
