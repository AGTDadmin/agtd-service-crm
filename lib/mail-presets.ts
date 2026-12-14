export const presetIds = ["m365", "workspace", "custom"] as const;
export type PresetId = (typeof presetIds)[number];
export const securities = ["starttls", "ssl", "none"] as const;
export type Security = (typeof securities)[number];

export const securityLabels: Record<Security, string> = {
  starttls: "STARTTLS",
  ssl: "SSL",
  none: "None",
};

export const mailPresets = {
  m365: {
    label: "GoDaddy Microsoft 365",
    smtpHost: "smtp.office365.com",
    smtpPort: 587,
    security: "starttls" as const,
    imapHost: "outlook.office365.com",
    imapPort: 993,
    detail:
      "Outgoing mail is smtp.office365.com, port 587, STARTTLS. Incoming mail is outlook.office365.com, port 993. This office sends mail, so Test & save checks the outgoing server.",
  },
  workspace: {
    label: "GoDaddy Workspace Email",
    smtpHost: "smtpout.secureserver.net",
    smtpPort: 465,
    security: "ssl" as const,
    imapHost: "imap.secureserver.net",
    imapPort: 993,
    detail:
      "Outgoing mail is smtpout.secureserver.net, port 465, SSL. Incoming mail is imap.secureserver.net, port 993. This office sends mail, so Test & save checks the outgoing server.",
  },
} as const;

export const customDetail =
  "Enter the outgoing host, port, and security. STARTTLS is usual for port 587. SSL is usual for port 465.";

export function presetLabel(preset: PresetId) {
  if (preset === "custom") return "Other / custom";
  return mailPresets[preset].label;
}

export function resolveOutgoing(input: {
  preset: PresetId;
  smtpHost: string;
  smtpPort: string;
  security: Security;
}):
  | { ok: true; smtpHost: string; smtpPort: number; security: Security }
  | { ok: false; message: string } {
  if (input.preset === "m365" || input.preset === "workspace") {
    const preset = mailPresets[input.preset];
    return {
      ok: true,
      smtpHost: preset.smtpHost,
      smtpPort: preset.smtpPort,
      security: preset.security,
    };
  }
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(input.smtpHost) || input.smtpHost.includes(".."))
    return { ok: false, message: "Enter the outgoing host for this mailbox." };
  const port = Number(input.smtpPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    return { ok: false, message: "Enter an outgoing port from 1 to 65535." };
  return { ok: true, smtpHost: input.smtpHost, smtpPort: port, security: input.security };
}

export function recurringMailAllowed(status: { state: string; autoInvoice: boolean }) {
  return status.state === "connected" && status.autoInvoice;
}
