import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { graphSendBody, createPkce, microsoftAuthorizeUrl, openOauthState, sealOauthState } from "../../lib/microsoft";

test("Microsoft sign-in uses PKCE and does not put the client secret in the authorize URL", () => {
  const previous = {
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_CLIENT_SECRET: process.env.MS_CLIENT_SECRET,
    MS_REDIRECT_URI: process.env.MS_REDIRECT_URI,
    SESSION_SECRET: process.env.SESSION_SECRET,
  };
  process.env.MS_CLIENT_ID = "app-id";
  process.env.MS_CLIENT_SECRET = "client-secret-value";
  process.env.MS_REDIRECT_URI = "https://crm.cleaninglagrange.com/api/email/microsoft/callback";
  process.env.SESSION_SECRET = "s".repeat(32);
  try {
    const pkce = createPkce();
    assert.equal(
      createHash("sha256").update(pkce.verifier).digest("base64url"),
      pkce.challenge,
    );
    const url = microsoftAuthorizeUrl(pkce);
    assert.match(url, /login\.microsoftonline\.com\/organizations/);
    assert.match(url, /code_challenge_method=S256/);
    assert.match(url, /offline_access/);
    assert.match(url, /Mail\.Send/);
    assert.match(url, /User\.Read/);
    assert.equal(url.includes("client-secret-value"), false);
    assert.equal(url.includes("client_secret"), false);
    const sealed = sealOauthState({
      state: pkce.state,
      verifier: pkce.verifier,
      exp: Date.now() + 60000,
    });
    assert.equal(openOauthState(sealed)?.verifier, pkce.verifier);
    assert.equal(openOauthState(sealed + "x"), null);
    const body = graphSendBody({
      to: "customer@example.com",
      subject: "Invoice",
      text: "View your invoice.",
      attachment: { name: "invoice.pdf", bytes: Buffer.from("pdf-bytes") },
    });
    assert.equal(body.saveToSentItems, true);
    assert.equal(body.message.attachments?.[0].contentBytes, Buffer.from("pdf-bytes").toString("base64"));
    assert.equal(JSON.stringify(body).includes("client-secret-value"), false);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});