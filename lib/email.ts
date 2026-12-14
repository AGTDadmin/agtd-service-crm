import "server-only";
import nodemailer from "nodemailer";
import {
  disconnectedCopy,
  envFallbackCopy,
  lockedCopy,
  microsoftReauthCopy,
} from "./mail-copy";
import { mailboxSecret, mailboxStatus } from "./mailbox";
import { sendGraphMail } from "./microsoft-mail";
import { formatFrom, transportOptions } from "./smtp";

export interface Message {
  to: string;
  subject: string;
  text: string;
  attachment?: { name: string; bytes: Buffer };
}
export interface EmailProvider {
  checkReady?(): void;
  send(message: Message): Promise<void>;
}

export type EmailMode = "smtp" | "resend" | "console";

export function emailMode(): EmailMode {
  const value = process.env.EMAIL_PROVIDER || "console";
  if (value === "console" || value === "smtp" || value === "resend") return value;
  if (value === "outlook")
    throw Error("Outlook delivery is not available. Use smtp, resend, or console.");
  throw Error("Configure EMAIL_PROVIDER.");
}

export function emailReady() {
  const mode = emailMode();
  if (mode === "smtp")
    return Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM);
  if (mode === "resend")
    return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  return false;
}

function envMailReady() {
  return emailMode() !== "console" && emailReady();
}

export function emailHold() {
  const state = mailboxStatus().state;
  if (state === "locked") return lockedCopy;
  if (state === "reauth") return microsoftReauthCopy;
  return null;
}

export function emailNotice() {
  const state = mailboxStatus().state;
  if (state === "connected" || state === "locked" || state === "reauth") return null;
  return envMailReady() ? envFallbackCopy : disconnectedCopy;
}

export function realEmail() {
  if (mailboxStatus().state === "connected") return true;
  return envMailReady();
}

export function emailStatus(): {
  provider: "SMTP" | "Resend" | "Console" | "Mailbox";
  ready: boolean;
} {
  const state = mailboxStatus().state;
  if (state === "connected") return { provider: "Mailbox", ready: true };
  try {
    const mode = emailMode();
    if (mode === "smtp") return { provider: "SMTP", ready: emailReady() };
    if (mode === "resend") return { provider: "Resend", ready: emailReady() };
  } catch {
    return { provider: "Console", ready: false };
  }
  return { provider: "Console", ready: false };
}

const consoleProvider: EmailProvider = {
  async send(message) {
    console.info("[console email]", {
      to: message.to,
      subject: message.subject,
      text: message.text.replace(/\/share\/[^\s]+/g, "/share/[private link]"),
      attachment: message.attachment?.name,
      bytes: message.attachment?.bytes.length ?? 0,
    });
  },
};

function pdfAttachment(message: Message) {
  if (!message.attachment) return undefined;
  return [
    {
      filename: message.attachment.name,
      content: message.attachment.bytes,
      contentType: "application/pdf",
    },
  ];
}

async function sendSmtp(message: Message) {
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: user ? { user, pass: process.env.SMTP_PASS || "" } : undefined,
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
    attachments: pdfAttachment(message),
  });
}

async function sendConnected(message: Message) {
  const secret = mailboxSecret();
  if (!secret) throw Error(emailHold() || "Email is not configured.");
  const transporter = nodemailer.createTransport(
    transportOptions({
      host: secret.smtpHost,
      port: secret.smtpPort,
      security: secret.security,
      user: secret.email,
      pass: secret.password,
    }),
  );
  await transporter.sendMail({
    from: formatFrom(secret.fromName, secret.email),
    to: message.to,
    subject: message.subject,
    text: message.text,
    attachments: pdfAttachment(message),
  });
}

async function sendResend(message: Message) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      attachments: message.attachment
        ? [
            {
              filename: message.attachment.name,
              content: message.attachment.bytes.toString("base64"),
            },
          ]
        : undefined,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Error("Email delivery failed (" + res.status + ").");
}

export function emailProvider(): EmailProvider {
  const status = mailboxStatus();
  const hold = emailHold();
  if (hold) {
    return {
      async send() {
        throw Error(hold);
      },
    };
  }
  if (status.state === "connected" && status.method === "microsoft") {
    return {
      async send(message) {
        await sendGraphMail(message);
      },
    };
  }
  if (status.state === "connected" && status.method === "smtp") {
    return {
      async send(message) {
        await sendConnected(message);
      },
    };
  }
  const mode = emailMode();
  if (mode === "console") return consoleProvider;
  if (!emailReady()) throw Error("Email is not configured.");
  return {
    async send(message) {
      if (mode === "smtp") await sendSmtp(message);
      else await sendResend(message);
    },
  };
}
