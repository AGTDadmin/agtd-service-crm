"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOffice } from "@/lib/auth";
import { exclusive } from "@/lib/db";
import { emailProvider, realEmail } from "@/lib/email";
import { mailboxStatus } from "@/lib/mailbox";
import { saveQuestion } from "@/lib/help-store";
import * as v from "@/lib/validation";

export type HelpFormResult = { ok: false; message: string };

function subjectName(name: string) {
  return name.replace(/[\r\n]+/g, " ").slice(0, 120);
}

async function deliver(input: { name: string; message: string; topic: string }) {
  const to = process.env.ADMIN_EMAIL || "";
  if (!z.email().safeParse(to).success) return false;
  if (mailboxStatus().state !== "connected" || !realEmail()) return false;
  await emailProvider().send({
    to,
    subject: "Help question from " + subjectName(input.name),
    text:
      input.name +
      " asked a question from the office help page.\n\nTopic: " +
      (input.topic || "Not specified") +
      "\n\n" +
      input.message,
  });
  return true;
}

export async function askHelp(
  _prev: HelpFormResult,
  form: FormData,
): Promise<HelpFormResult> {
  await requireOffice();
  const parsed = v.helpQuestionInput.safeParse({
    name: form.get("name"),
    message: form.get("message"),
    topic: form.get("topic") ?? "",
  });
  if (!parsed.success)
    return { ok: false, message: "Enter your name and a question, then try again." };
  const question = parsed.data;
  let outcome: "sent" | "saved" | "kept" = "saved";
  if (mailboxStatus().state === "connected") {
    try {
      outcome = (await deliver(question)) ? "sent" : "saved";
    } catch {
      outcome = "kept";
    }
  }
  if (outcome !== "sent") {
    await exclusive(async () => {
      saveQuestion(question);
    });
  }
  revalidatePath("/help");
  redirect("/help?asked=" + outcome);
}
