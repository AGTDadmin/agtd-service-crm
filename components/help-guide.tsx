"use client";
import { useState } from "react";
import type { HelpSection } from "@/lib/help-guide";

function textOf(section: HelpSection) {
  return [
    section.title,
    ...section.blocks.flatMap((block) => (block.type === "p" ? [block.text] : block.items)),
  ]
    .join(" ")
    .toLowerCase();
}

export function HelpGuide({ sections }: { sections: HelpSection[] }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = sections.filter((section) => !needle || textOf(section).includes(needle));
  return (
    <div className="stack">
      <label>
        Search help
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Invoices, payroll, PIN"
        />
      </label>
      {shown.length ? (
        shown.map((section) => (
          <details
            key={section.id + (needle ? ":open" : "")}
            className="guide"
            open={needle ? true : undefined}
          >
            <summary>{section.title}</summary>
            <div className="guide-body">
              {section.blocks.map((block, index) =>
                block.type === "p" ? (
                  <p key={index}>{block.text}</p>
                ) : (
                  <ul key={index}>
                    {block.items.map((item, itemIndex) => (
                      <li key={itemIndex}>{item}</li>
                    ))}
                  </ul>
                ),
              )}
            </div>
          </details>
        ))
      ) : (
        <p className="empty">Nothing in the guide matches that search.</p>
      )}
    </div>
  );
}
