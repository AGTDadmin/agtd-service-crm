import { smtpAuthHint } from "./mail-copy";
import type { Security } from "./mail-presets";

export function formatFrom(name: string, email: string) {
  const safe = name.replace(/[\r\n"]/g, "").trim();
  return safe ? `"${safe}" <${email}>` : email;
}

export function transportOptions(input: {
  host: string;
  port: number;
  security: Security;
  user: string;
  pass: string;
}) {
  return {
    host: input.host,
    port: input.port,
    secure: input.security === "ssl",
    requireTLS: input.security === "starttls",
    ignoreTLS: input.security === "none",
    auth: { user: input.user, pass: input.pass },
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 20000,
  };
}

export function plainMailError(
  error: unknown,
  input: { password: string; preset: string; host: string },
) {
  const raw = error instanceof Error ? error.message : "";
  const scrubbed = raw
    .split(input.password)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  let message = "The mail server did not accept this mailbox.";
  if (/auth|535|invalid login|username and password/i.test(scrubbed))
    message = "The mail server rejected that email address or password.";
  else if (/timed?\s?out|ECONNECTION|ENOTFOUND|getaddrinfo|certificate|ECONNREFUSED/i.test(scrubbed))
    message = "The office could not reach that mail server. Check the host, port, and security.";
  else if (scrubbed && scrubbed.length < 180 && !/pass/i.test(scrubbed))
    message = "The mail server did not accept this mailbox. " + scrubbed;
  const microsoft =
    input.preset === "m365" || input.host.toLowerCase() === "smtp.office365.com";
  if (microsoft) message += " " + smtpAuthHint;
  return message;
}
