"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { exclusive } from "@/lib/db";
import { missingKeyCopy } from "@/lib/secret-box";
import { readMailboxForm } from "@/lib/mailbox-form";
import {
  clearMailbox,
  saveConnected,
  setAutoInvoice,
  verifyAndSendTest,
  withMailboxLock,
} from "@/lib/mailbox";
import { encryptionReady } from "@/lib/secret-box";

export type MailFormResult = { ok: false; message: string };

function plain(error: unknown, password: string) {
  const message = error instanceof Error ? error.message : "";
  const scrubbed = password ? message.split(password).join("") : message;
  if (
    scrubbed.startsWith("Email ") ||
    scrubbed.startsWith("The mail ") ||
    scrubbed.startsWith("The office ") ||
    scrubbed.startsWith("Check ") ||
    scrubbed.startsWith("Enter ")
  )
    return scrubbed;
  return "Email could not be connected. Check the mailbox settings and try again.";
}

export async function testAndSaveEmail(
  _prev: MailFormResult,
  form: FormData,
): Promise<MailFormResult> {
  await requireAdmin();
  const parsed = readMailboxForm(form);
  if (!parsed.ok) return parsed;
  if (!encryptionReady()) return { ok: false, message: missingKeyCopy };
  try {
    await verifyAndSendTest(parsed.value);
    await exclusive(async () => {
      await withMailboxLock(() => {
        saveConnected(parsed.value);
      });
    });
  } catch (error) {
    return { ok: false, message: plain(error, parsed.value.password) };
  }
  revalidatePath("/settings");
  revalidatePath("/admin", "layout");
  redirect("/settings?email=connected");
}

export async function disconnectEmail() {
  await requireAdmin();
  await exclusive(async () => {
    await withMailboxLock(() => {
      clearMailbox();
    });
  });
  revalidatePath("/settings");
  revalidatePath("/admin", "layout");
  redirect("/settings");
}

export async function saveAutoInvoice(form: FormData) {
  await requireAdmin();
  const on = form.get("autoInvoice") === "on";
  await exclusive(async () => {
    await withMailboxLock(() => {
      setAutoInvoice(on);
    });
  });
  revalidatePath("/settings");
  redirect("/settings");
}
