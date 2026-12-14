import "server-only";
import { join } from "node:path";
import nodemailer from "nodemailer";
import { dataDir, readJson, writeJson } from "./data-file";
import { lockedCopy, microsoftReauthCopy } from "./mail-copy";
import {
  presetLabel,
  type PresetId,
  type Security,
} from "./mail-presets";
import type { MailboxDraft } from "./mailbox-form";
import { decryptSecret, encryptSecret, encryptionReady, missingKeyCopy } from "./secret-box";
import { formatFrom, plainMailError, transportOptions } from "./smtp";

type StoredAccount = {
  fromName: string;
  email: string;
  preset: PresetId;
  smtpHost: string;
  smtpPort: number;
  security: Security;
  password: string;
};

type MicrosoftAccount = {
  email: string;
  fromName: string;
  refreshToken: string;
  accessToken: string;
  accessExpiresAt: number;
  needsReauth: boolean;
};

type Store = {
  version: 1;
  autoInvoice: boolean;
  provider?: "microsoft" | "smtp";
  account?: StoredAccount;
  microsoft?: MicrosoftAccount;
};

export type MailboxStatus = {
  state: "off" | "locked" | "connected" | "reauth";
  method: "none" | "microsoft" | "smtp";
  autoInvoice: boolean;
  fromName: string;
  email: string;
  preset: PresetId;
  smtpHost: string;
  smtpPort: number;
  security: Security;
  presetName: string;
};

const off: MailboxStatus = {
  state: "off",
  method: "none",
  autoInvoice: false,
  fromName: "",
  email: "",
  preset: "m365",
  smtpHost: "",
  smtpPort: 0,
  security: "starttls",
  presetName: "",
};

let mailboxQueue: Promise<unknown> = Promise.resolve();

export function withMailboxLock<T>(fn: () => Promise<T> | T) {
  const run = mailboxQueue.then(fn, fn);
  mailboxQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function file() {
  return join(dataDir(), "email-settings.json");
}

function isSecurity(value: unknown): value is Security {
  return value === "starttls" || value === "ssl" || value === "none";
}

function isPreset(value: unknown): value is PresetId {
  return value === "m365" || value === "workspace" || value === "custom";
}

function isAccount(value: unknown): value is StoredAccount {
  if (!value || typeof value !== "object") return false;
  const row = value as StoredAccount;
  return (
    typeof row.fromName === "string" &&
    typeof row.email === "string" &&
    typeof row.password === "string" &&
    row.password.length > 0 &&
    isPreset(row.preset) &&
    typeof row.smtpHost === "string" &&
    typeof row.smtpPort === "number" &&
    isSecurity(row.security)
  );
}

function isMicrosoft(value: unknown): value is MicrosoftAccount {
  if (!value || typeof value !== "object") return false;
  const row = value as MicrosoftAccount;
  return (
    typeof row.email === "string" &&
    typeof row.fromName === "string" &&
    typeof row.refreshToken === "string" &&
    row.refreshToken.length > 0 &&
    typeof row.accessToken === "string" &&
    typeof row.accessExpiresAt === "number" &&
    typeof row.needsReauth === "boolean"
  );
}

function readStore(): Store {
  const parsed = readJson<Store>(file());
  if (!parsed || parsed.version !== 1) return { version: 1, autoInvoice: false };
  const account = isAccount(parsed.account) ? parsed.account : undefined;
  const microsoft = isMicrosoft(parsed.microsoft) ? parsed.microsoft : undefined;
  const provider =
    parsed.provider === "microsoft" || parsed.provider === "smtp"
      ? parsed.provider
      : microsoft
        ? "microsoft"
        : account
          ? "smtp"
          : undefined;
  return {
    version: 1,
    autoInvoice: parsed.autoInvoice === true,
    provider,
    account,
    microsoft,
  };
}

function writeStore(store: Store) {
  const next: Store = {
    version: 1,
    autoInvoice: store.autoInvoice === true,
  };
  if (store.provider) next.provider = store.provider;
  if (store.account) next.account = store.account;
  if (store.microsoft) next.microsoft = store.microsoft;
  writeJson(file(), next);
}

function smtpStatus(store: Store, account: StoredAccount): MailboxStatus {
  const base = {
    method: "smtp" as const,
    autoInvoice: store.autoInvoice,
    fromName: account.fromName,
    email: account.email,
    preset: account.preset,
    smtpHost: account.smtpHost,
    smtpPort: account.smtpPort,
    security: account.security,
    presetName: presetLabel(account.preset),
  };
  if (!encryptionReady()) return { state: "locked", ...base };
  try {
    decryptSecret(account.password);
    return { state: "connected", ...base };
  } catch {
    return { state: "locked", ...base };
  }
}

function microsoftStatus(store: Store, account: MicrosoftAccount): MailboxStatus {
  const base = {
    method: "microsoft" as const,
    autoInvoice: store.autoInvoice,
    fromName: account.fromName,
    email: account.email,
    preset: "m365" as const,
    smtpHost: "",
    smtpPort: 0,
    security: "starttls" as const,
    presetName: "Microsoft 365",
  };
  if (!encryptionReady()) return { state: "locked", ...base };
  try {
    decryptSecret(account.refreshToken);
  } catch {
    return { state: "locked", ...base };
  }
  if (account.needsReauth) return { state: "reauth", ...base };
  return { state: "connected", ...base };
}

export function mailboxStatus(): MailboxStatus {
  const store = readStore();
  if (store.provider === "microsoft" && store.microsoft)
    return microsoftStatus(store, store.microsoft);
  if (store.account) return smtpStatus(store, store.account);
  return { ...off, autoInvoice: store.autoInvoice };
}

export function mailboxSecret(): (MailboxDraft & { fromName: string }) | null {
  const store = readStore();
  if (store.provider === "microsoft" || !store.account || !encryptionReady()) return null;
  try {
    return {
      preset: store.account.preset,
      fromName: store.account.fromName,
      email: store.account.email,
      password: decryptSecret(store.account.password),
      smtpHost: store.account.smtpHost,
      smtpPort: store.account.smtpPort,
      security: store.account.security,
    };
  } catch {
    return null;
  }
}

export function saveConnected(draft: MailboxDraft) {
  if (!encryptionReady()) throw Error(missingKeyCopy);
  const store = readStore();
  writeStore({
    version: 1,
    autoInvoice: store.autoInvoice,
    provider: "smtp",
    account: {
      fromName: draft.fromName,
      email: draft.email,
      preset: draft.preset,
      smtpHost: draft.smtpHost,
      smtpPort: draft.smtpPort,
      security: draft.security,
      password: encryptSecret(draft.password),
    },
  });
}

export function saveMicrosoft(input: {
  email: string;
  fromName: string;
  refreshToken: string;
  accessToken: string;
  expiresIn: number;
}) {
  if (!encryptionReady()) throw Error(missingKeyCopy);
  const store = readStore();
  writeStore({
    version: 1,
    autoInvoice: store.autoInvoice,
    provider: "microsoft",
    microsoft: {
      email: input.email,
      fromName: input.fromName,
      refreshToken: encryptSecret(input.refreshToken),
      accessToken: encryptSecret(input.accessToken),
      accessExpiresAt: Date.now() + input.expiresIn * 1000,
      needsReauth: false,
    },
  });
}

export function markMicrosoftReauth() {
  const store = readStore();
  if (!store.microsoft) return;
  writeStore({
    ...store,
    provider: "microsoft",
    microsoft: {
      ...store.microsoft,
      needsReauth: true,
      accessToken: "",
      accessExpiresAt: 0,
    },
  });
}

export function updateMicrosoftTokens(input: {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}) {
  const store = readStore();
  if (!store.microsoft) return;
  writeStore({
    ...store,
    provider: "microsoft",
    microsoft: {
      ...store.microsoft,
      refreshToken: encryptSecret(input.refreshToken),
      accessToken: encryptSecret(input.accessToken),
      accessExpiresAt: Date.now() + input.expiresIn * 1000,
      needsReauth: false,
    },
  });
}

export function microsoftSession():
  | { ok: true; refresh: string; access: string; expiresAt: number }
  | { ok: false; reason: "missing" | "reauth" | "locked"; message: string } {
  const store = readStore();
  if (store.provider !== "microsoft" || !store.microsoft)
    return { ok: false, reason: "missing", message: "Email is not configured." };
  if (store.microsoft.needsReauth)
    return { ok: false, reason: "reauth", message: microsoftReauthCopy };
  if (!encryptionReady()) return { ok: false, reason: "locked", message: lockedCopy };
  try {
    return {
      ok: true,
      refresh: decryptSecret(store.microsoft.refreshToken),
      access: store.microsoft.accessToken ? decryptSecret(store.microsoft.accessToken) : "",
      expiresAt: store.microsoft.accessExpiresAt,
    };
  } catch {
    return { ok: false, reason: "locked", message: lockedCopy };
  }
}

export function clearMailbox() {
  const store = readStore();
  writeStore({ version: 1, autoInvoice: store.autoInvoice });
}

export function setAutoInvoice(on: boolean) {
  const store = readStore();
  writeStore({ ...store, autoInvoice: on });
}

export async function verifyAndSendTest(draft: MailboxDraft) {
  const transporter = nodemailer.createTransport(
    transportOptions({
      host: draft.smtpHost,
      port: draft.smtpPort,
      security: draft.security,
      user: draft.email,
      pass: draft.password,
    }),
  );
  try {
    await transporter.verify();
    await transporter.sendMail({
      from: formatFrom(draft.fromName, draft.email),
      to: draft.email,
      subject: "Test email from your service office",
      text:
        "This is a test from your service office. If you can read it, " +
        draft.email +
        " can send quotes and invoices.",
    });
  } catch (error) {
    throw Error(
      plainMailError(error, {
        password: draft.password,
        preset: draft.preset,
        host: draft.smtpHost,
      }),
    );
  }
}
