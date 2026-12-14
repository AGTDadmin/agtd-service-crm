import { join } from "node:path";
import { dataDir, readJson, writeJson } from "./data-file";

type Ledger = { sent: Record<string, string> };

function file() {
  return join(dataDir(), "invoice-sends.json");
}

function read(): Ledger {
  const parsed = readJson<Ledger>(file());
  if (!parsed || typeof parsed !== "object" || !parsed.sent || typeof parsed.sent !== "object")
    return { sent: {} };
  return { sent: { ...parsed.sent } };
}

export function sendKey(agreementId: string, period: string) {
  return agreementId + ":" + period;
}

// True the first time this agreement and period is claimed. A later run must not send again.
export function claimSend(agreementId: string, period: string) {
  const key = sendKey(agreementId, period);
  const ledger = read();
  if (ledger.sent[key]) return false;
  ledger.sent[key] = new Date().toISOString();
  writeJson(file(), ledger);
  return true;
}

export function releaseSend(agreementId: string, period: string) {
  const key = sendKey(agreementId, period);
  const ledger = read();
  if (!ledger.sent[key]) return;
  delete ledger.sent[key];
  writeJson(file(), ledger);
}
