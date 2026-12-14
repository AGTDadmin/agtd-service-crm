import * as v from "./validation";
import { resolveOutgoing, type PresetId, type Security } from "./mail-presets";

export type MailboxDraft = {
  preset: PresetId;
  fromName: string;
  email: string;
  password: string;
  smtpHost: string;
  smtpPort: number;
  security: Security;
};

export function readMailboxForm(
  form: FormData,
): { ok: true; value: MailboxDraft } | { ok: false; message: string } {
  const parsed = v.mailboxInput.safeParse({
    preset: form.get("preset"),
    fromName: form.get("fromName"),
    email: form.get("email"),
    password: form.get("password"),
    smtpHost: String(form.get("smtpHost") ?? ""),
    smtpPort: String(form.get("smtpPort") ?? ""),
    security: form.get("security") || "starttls",
  });
  if (!parsed.success)
    return {
      ok: false,
      message: "Check the from name, email address, password, and mail server, then try again.",
    };
  const outgoing = resolveOutgoing(parsed.data);
  if (!outgoing.ok) return outgoing;
  return {
    ok: true,
    value: {
      preset: parsed.data.preset,
      fromName: parsed.data.fromName,
      email: parsed.data.email,
      password: parsed.data.password,
      smtpHost: outgoing.smtpHost,
      smtpPort: outgoing.smtpPort,
      security: outgoing.security,
    },
  };
}
