"use client";
import { useRef } from "react";
import { pricingModes, tasks, weekdays } from "@/lib/schema";
import { frequencies } from "@/lib/schedule";

export function ConvertModal({
  action,
  quoteId,
  lines,
  frequency,
  start,
}: {
  action: (data: FormData) => void | Promise<void>;
  quoteId: string;
  lines: { id: string; description: string }[];
  frequency: string;
  start: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()}>
        Convert to service agreement
      </button>
      <dialog ref={dialog} className="modal">
        <form action={action} className="card stack">
          <h2>Create the service agreement</h2>
          <input type="hidden" name="id" value={quoteId} />
          <label>
            Pricing mode
            <select name="pricingMode" defaultValue="Flat per period">
              {pricingModes.map((mode) => (
                <option key={mode}>{mode}</option>
              ))}
            </select>
          </label>
          <label>
            Billing frequency
            <select name="frequency" defaultValue={frequency || "Monthly"}>
              {frequencies.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Service days</legend>
            <div className="row">
              {weekdays.map((day) => (
                <label key={day} className="check">
                  <input type="checkbox" name="days" value={day} />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Start date
            <input type="date" name="start" defaultValue={start} required />
          </label>
          <label>
            Next invoice date
            <input type="date" name="next" defaultValue={start} required />
          </label>
          <div className="stack">
            <h3>Checklist items</h3>
            {lines.length ? (
              lines.map((line) => (
                <div className="editor" key={line.id}>
                  <label className="check">
                    <input type="checkbox" name="include" value={line.id} defaultChecked />
                    {line.description}
                  </label>
                  <label>
                    How often
                    <select name={"frequency-" + line.id} defaultValue="Every Visit">
                      {tasks.map((task) => (
                        <option key={task}>{task}</option>
                      ))}
                    </select>
                  </label>
                </div>
              ))
            ) : (
              <p className="muted">This quote has no lines to copy.</p>
            )}
          </div>
          <input type="hidden" name="lines" value="" />
          <div className="row">
            <button
              type="submit"
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (!form) return;
                const chosen = [...form.querySelectorAll<HTMLInputElement>("input[name=include]:checked")].map(
                  (input) => ({
                    id: input.value,
                    include: true,
                    frequency:
                      form.querySelector<HTMLSelectElement>(
                        "select[name=frequency-" + input.value + "]",
                      )?.value || "Every Visit",
                  }),
                );
                const hidden = form.querySelector<HTMLInputElement>("input[name=lines]");
                if (hidden) hidden.value = JSON.stringify(chosen);
              }}
            >
              Create agreement
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
