import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { dataDir, readJson, writeJson } from "./data-file";

export type HelpQuestion = {
  id: string;
  name: string;
  message: string;
  topic: string;
  createdAt: string;
};

function file() {
  return join(dataDir(), "help-questions.json");
}

function isQuestion(value: unknown): value is HelpQuestion {
  if (!value || typeof value !== "object") return false;
  const row = value as HelpQuestion;
  return (
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    typeof row.message === "string" &&
    typeof row.topic === "string" &&
    typeof row.createdAt === "string"
  );
}

export function listQuestions() {
  const rows = readJson<unknown>(file());
  if (!Array.isArray(rows)) return [];
  return rows.filter(isQuestion);
}

export function saveQuestion(input: { name: string; message: string; topic: string }) {
  const row: HelpQuestion = {
    id: randomBytes(12).toString("hex"),
    name: input.name,
    message: input.message,
    topic: input.topic,
    createdAt: new Date().toISOString(),
  };
  writeJson(file(), [row, ...listQuestions()].slice(0, 200));
  return row;
}
