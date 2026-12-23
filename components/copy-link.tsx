"use client";
import { useState } from "react";

export function CopyLink({
  url,
  label = "Customer link",
}: {
  url: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
      <input readOnly value={url} aria-label={label} />
    </div>
  );
}
