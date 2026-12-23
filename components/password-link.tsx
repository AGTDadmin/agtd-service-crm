"use client";
import { useActionState } from "react";
import { createPasswordLink } from "@/app/actions";
import { CopyLink } from "./copy-link";

const initial = { url: "", error: "" };

export function PasswordLinkPanel({ employeeId }: { employeeId: string }) {
  const [state, action, pending] = useActionState(createPasswordLink, initial);
  return (
    <section className="card stack">
      <h2>Office password</h2>
      <p className="muted">
        Create a one-time link so this person can set their own password. The
        link expires in 48 hours and works once. Copy it and send it by text or
        email. A new link cancels any unused link from before.
      </p>
      <form action={action}>
        <input type="hidden" name="id" value={employeeId} />
        <button disabled={pending}>
          {pending ? "Creating link" : "Create password link"}
        </button>
      </form>
      {state.error && <p role="alert">{state.error}</p>}
      {state.url && (
        <>
          <p>Copy this link and send it. Do not post it in a public place.</p>
          <CopyLink url={state.url} label="Password link" />
        </>
      )}
    </section>
  );
}
