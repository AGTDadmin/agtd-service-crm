"use client";
import { useState } from "react";
import { tasks } from "@/lib/schema";
export type EditorRow = {
  id: string;
  description: string;
  area: string;
  frequency: string;
  quantity: string;
  price: string;
};
const blank = (): EditorRow => ({
  id: "",
  description: "",
  area: "",
  frequency: "Every Visit",
  quantity: "1",
  price: "0.00",
});
export function Editor({
  items = false,
  initial = [],
}: {
  items?: boolean;
  initial?: EditorRow[];
}) {
  const [rows, set] = useState(() =>
    initial.length ? initial : items ? [] : [blank()],
  );
  const update = (i: number, k: keyof EditorRow, value: string) =>
    set(rows.map((r, j) => (i === j ? { ...r, [k]: value } : r)));
  const move = (i: number, d: number) => {
    const a = [...rows];
    [a[i], a[i + d]] = [a[i + d], a[i]];
    set(a);
  };
  return (
    <section className="stack">
      <h2>{items ? "Service checklist" : "Line items"}</h2>
      <input
        type="hidden"
        name={items ? "items" : "lines"}
        value={JSON.stringify(rows)}
      />
      {rows.map((r, i) => (
        <div key={i} className="editor">
          <label>
            {items ? "Task" : "Description"}
            <input
              required
              value={r.description}
              onChange={(e) => update(i, "description", e.target.value)}
            />
          </label>
          <div className="grid2">
            {items ? (
              <>
                <label>
                  Area
                  <input
                    value={r.area}
                    onChange={(e) => update(i, "area", e.target.value)}
                  />
                </label>
                <label>
                  How often
                  <select
                    value={r.frequency}
                    onChange={(e) => update(i, "frequency", e.target.value)}
                  >
                    {tasks.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  Quantity
                  <input
                    type="number"
                    min=".01"
                    step=".01"
                    required
                    value={r.quantity}
                    onChange={(e) => update(i, "quantity", e.target.value)}
                  />
                </label>
                <label>
                  Unit price ($)
                  <input
                    type="number"
                    min="0"
                    step=".01"
                    required
                    value={r.price}
                    onChange={(e) => update(i, "price", e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          <div className="row">
            {items && (
              <>
                <button
                  type="button"
                  className="secondary"
                  disabled={!i}
                  onClick={() => move(i, -1)}
                >
                  Move up
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, 1)}
                >
                  Move down
                </button>
              </>
            )}
            <button
              className="secondary"
              type="button"
              onClick={() => set(rows.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <div>
        <button
          className="secondary"
          type="button"
          onClick={() => set([...rows, blank()])}
        >
          + Add {items ? "task" : "line"}
        </button>
      </div>
    </section>
  );
}
