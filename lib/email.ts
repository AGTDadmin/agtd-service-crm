import "server-only";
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
const consoleProvider: EmailProvider = {
  async send(m) {
    // Public document links are bearer credentials. Emit metadata only.
    console.info("[console email]", {
      to: m.to,
      subject: m.subject,
      text: m.text.replace(/\/share\/[^\s]+/g, "/share/[private link]"),
      attachment: m.attachment.name,
      bytes: m.attachment.bytes.length,
    });
  },
};
const outlook: EmailProvider = {
  checkReady() {
    throw Error("Outlook setup is pending.");
  },
  async send(message) {
    // Stub only. A later phase will supply consented credentials and delivery tracking.
    const payload = {
      message: {
        subject: message.subject,
        body: { contentType: "Text", content: message.text },
        toRecipients: [{ emailAddress: { address: message.to } }],
        attachments: [
          {
            "@odata.type": "#microsoft.graph.fileAttachment",
            name: message.attachment.name,
            contentType: "application/pdf",
            contentBytes: message.attachment.bytes.toString("base64"),
          },
        ],
      },
      saveToSentItems: true,
    };
    return graphSendMail(payload);
  },
};
export function emailProvider(): EmailProvider {
  switch (process.env.EMAIL_PROVIDER) {
    case "console":
      return consoleProvider;
    case "outlook":
      return outlook;
    default:
      throw Error("Configure EMAIL_PROVIDER.");
  }
}

// Future POST https://graph.microsoft.com/v1.0/me/sendMail
async function graphSendMail(_payload: unknown): Promise<void> {
  throw Error("Outlook delivery is pending Microsoft Graph sendMail setup.");
}
