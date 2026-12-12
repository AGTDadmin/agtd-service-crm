import "server-only";
import nodemailer from "nodemailer";

export interface Message {
  to: string;
  subject: string;
  text: string;
  attachment: { name: string; bytes: Buffer };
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

export function realEmail() {
  return emailMode() !== "console" && emailReady();
}

export function emailStatus(): {
  provider: "SMTP" | "Resend" | "Console";
  ready: boolean;
} {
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
      attachment: message.attachment.name,
      bytes: message.attachment.bytes.length,
    });
  },
};

async function sendSmtp(message: Message) {
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: user
      ? { user, pass: process.env.SMTP_PASS || "" }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
    attachments: [
      {
        filename: message.attachment.name,
        content: message.attachment.bytes,
        contentType: "application/pdf",
      },
    ],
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
      attachments: [
        {
          filename: message.attachment.name,
          content: message.attachment.bytes.toString("base64"),
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Error("Email delivery failed (" + res.status + ").");
}

export function emailProvider(): EmailProvider {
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
