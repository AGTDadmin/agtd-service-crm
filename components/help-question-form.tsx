"use client";
import { useActionState } from "react";
import { askHelp } from "@/app/help-actions";

const empty = { ok: false as const, message: "" };

export function HelpQuestionForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(askHelp, empty);
  return (
    <form action={action} className="card stack">
      <h2>Have a question?</h2>
      <p className="muted">
        Send a note to Josh. If email is connected, it is emailed. If email is not connected, it is saved here for Josh.
      </p>
      <label>
        Name
        <input name="name" defaultValue={name} required maxLength={120} />
      </label>
      <label>
        Question
        <textarea name="message" required maxLength={4000} rows={5} />
      </label>
      <label>
        Page or topic (optional)
        <input name="topic" maxLength={200} />
      </label>
      {state.message && (
        <p className="banner bad" role="alert">
          {state.message}
        </p>
      )}
      <button disabled={pending}>{pending ? "Sending..." : "Send question"}</button>
    </form>
  );
}
