"use client";
import { useState } from "react";

export function ColorField({ value }: { value: string }) {
  const start = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#2f6290";
  const [color, setColor] = useState(start);
  const safe = /^#[0-9a-fA-F]{6}$/.test(color) ? color : start;
  return (
    <div className="grid2">
      <label>
        Brand color
        <input
          type="color"
          value={safe}
          onChange={(event) => setColor(event.target.value)}
        />
      </label>
      <label>
        Hex
        <input
          name="color"
          value={color}
          pattern="#[0-9a-fA-F]{6}"
          onChange={(event) => setColor(event.target.value)}
          required
        />
      </label>
    </div>
  );
}
