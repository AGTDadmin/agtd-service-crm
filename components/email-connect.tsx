"use client";
import { useActionState, useState } from "react";
import { testAndSaveEmail } from "@/app/email-actions";
import { customDetail, mailPresets, type PresetId } from "@/lib/mail-presets";

const empty = { ok: false as const, message: "" };

export function EmailConnect({
  preset,
  fromName,
  email,
  keyReady,
}: {
  preset: PresetId;
  fromName: string;
  email: string;
  keyReady: boolean;
}) {
  const [state, action, pending] = useActionState(testAndSaveEmail, empty);
  const [choice, setChoice] = useState<PresetId>(preset);
  const detail =
    choice === "custom" ? customDetail : mailPresets[choice].detail;
  return (
    <form action={action} className="stack" autoComplete="off">
      <label>
        Mailbox type
        <select
          name="preset"
          value={choice}
          onChange={(event) => setChoice(event.target.value as PresetId)}
        >
          <option value="m365">GoDaddy Microsoft 365</option>
          <option value="workspace">GoDaddy Workspace Email</option>
          <option value="custom">Other / custom</option>
        </select>
      </label>
      <p className="muted">{detail}</p>
      {choice === "custom" && (
        <div className="grid2">
          <label>
            Outgoing host
            <input name="smtpHost" required autoComplete="off" />
          </label>
          <label>
            Outgoing port
            <input name="smtpPort" type="number" min="1" max="65535" required defaultValue="587" />
          </label>
          <label>
            Security
            <select name="security" defaultValue="starttls">
              <option value="starttls">STARTTLS</option>
              <option value="ssl">SSL</option>
              <option value="none">None</option>
            </select>
          </label>
        </div>
      )}
      <label>
        From name
        <input name="fromName" defaultValue={fromName} required maxLength={120} />
      </label>
      <label>
        Email address
        <input name="email" type="email" defaultValue={email} required autoComplete="off" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          autoComplete="new-password"
          maxLength={200}
        />
      </label>
      {!keyReady && (
        <p className="banner bad" role="status">
          Email cannot be saved yet. Add EMAIL_ENCRYPTION_KEY on the server, then try Test & save again.
        </p>
      )}
      {state.message && (
        <p className="banner bad" role="alert">
          {state.message}
        </p>
      )}
      <p className="muted">
        Test & save checks the outgoing login and sends a test message to this address.
      </p>
      <button disabled={pending || !keyReady}>{pending ? "Testing..." : "Test & save"}</button>
    </form>
  );
}
