export function outLabel(reason: string, coverName = "") {
  const why = reason.trim() || "Out";
  return coverName ? `Out (${why}) - Covered by ${coverName}` : `Out (${why})`;
}

export function coverLabel(originalName: string) {
  return `Covering for ${originalName}`;
}

export function coverNameFromNote(note: string) {
  const line = note.split("\n").find((item) => /^Covered by /i.test(item.trim()));
  if (!line) return "";
  return line.trim().replace(/^Covered by /i, "").replace(/\.$/, "");
}

export function originalNameFromNote(note: string) {
  const line = note
    .split("\n")
    .find((item) => /^Covering for /i.test(item.trim()));
  if (!line) return "";
  return line.trim().replace(/^Covering for /i, "").replace(/\.$/, "");
}

export function coveredByNote(name: string, extra = "") {
  const reason = extra.replace(/\s+/g, " ").trim();
  return reason ? `Covered by ${name}. ${reason}` : `Covered by ${name}.`;
}
