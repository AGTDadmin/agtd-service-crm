import "server-only";
import { microsoftReauthCopy } from "./mail-copy";
import {
  markMicrosoftReauth,
  microsoftSession,
  updateMicrosoftTokens,
  withMailboxLock,
} from "./mailbox";
import { graphSendBody, refreshMicrosoftToken } from "./microsoft";

async function ensureAccessToken() {
  const session = microsoftSession();
  if (!session.ok) {
    throw Error(session.reason === "locked" ? session.message : microsoftReauthCopy);
  }
  if (session.access && session.expiresAt > Date.now() + 60000) return session.access;
  const next = await refreshMicrosoftToken(session.refresh);
  if (!next.ok) {
    if (next.reauth) markMicrosoftReauth();
    throw Error(microsoftReauthCopy);
  }
  updateMicrosoftTokens({
    accessToken: next.accessToken,
    refreshToken: next.refreshToken,
    expiresIn: next.expiresIn,
  });
  return next.accessToken;
}

export async function sendGraphMail(message: {
  to: string;
  subject: string;
  text: string;
  attachment?: { name: string; bytes: Buffer };
}) {
  const token = await withMailboxLock(ensureAccessToken);
  const res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(graphSendBody(message)),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 202 || res.status === 200) return;
  if (res.status === 401) {
    markMicrosoftReauth();
    throw Error(microsoftReauthCopy);
  }
  if (res.status === 403)
    throw Error(
      "Microsoft refused to send mail. An admin may need to grant Mail.Send for this mailbox, then sign in again.",
    );
  throw Error("Microsoft could not send that message.");
}
