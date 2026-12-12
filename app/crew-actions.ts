"use server";
import { redirect } from "next/navigation";
import { loginCrew, logout, requireCrew } from "@/lib/auth";
import {
  arr,
  exclusive,
  get,
  linked,
  list,
  num,
  put,
  str,
  uploadAttachment,
} from "@/lib/db";
import { formatPhone } from "@/lib/format";
import { hoursBetween } from "@/lib/payroll";
import { today } from "@/lib/schedule";
import { timeEntryFields } from "@/lib/staff";
import * as v from "@/lib/validation";

const string = (d: FormData, key: string) => String(d.get(key) ?? "");

export async function crewSignIn(d: FormData) {
  const phone = formatPhone(string(d, "phone"));
  if (await loginCrew(phone, string(d, "pin"))) redirect("/crew");
  redirect("/crew?failed=1");
}

export async function crewSignOut() {
  await logout();
  redirect("/crew");
}

async function ownShift(shiftId: string, employeeId: string) {
  const shift = await get("shifts", shiftId);
  if (!linked(shift, "Employee", employeeId))
    throw Error("That shift is not on your schedule.");
  if (str(shift, "Status") === "Cancelled" || str(shift, "Status") === "Out")
    throw Error("That shift is not on your schedule.");
  return shift;
}

export async function clock(d: FormData) {
  const current = await requireCrew();
  const shiftId = v.id.parse(d.get("shift"));
  await exclusive(async () => {
    const shift = await ownShift(shiftId, current.employeeId);
    const employee = await get("employees", current.employeeId);
    const entries = (await list("entries")).filter(
      (entry) =>
        linked(entry, "Employee", current.employeeId) &&
        str(entry, "Date") === (str(shift, "Date") || today()),
    );
    const open = entries.find((entry) => !str(entry, "Clock Out"));
    if (!open) {
      await put(
        "entries",
        timeEntryFields({
          date: str(shift, "Date") || today(),
          clockIn: new Date().toISOString(),
          clockOut: "",
          hours: 0,
          snapshot: num(employee, "Pay Rate") || null,
          approved: false,
          notes: "",
          employeeId: current.employeeId,
          clientId: arr(shift, "Client")[0] || "",
          shiftId,
        }),
      );
      return;
    }
    const clockOut = new Date().toISOString();
    await put(
      "entries",
      {
        "Clock Out": clockOut,
        Hours: hoursBetween(str(open, "Clock In"), clockOut),
      },
      open.id,
    );
  });
  redirect("/crew");
}

export async function saveChecklist(d: FormData) {
  const current = await requireCrew();
  const shiftId = v.id.parse(d.get("shift"));
  const done = d
    .getAll("done")
    .map(String)
    .filter((item) => v.id.safeParse(item).success);
  await exclusive(async () => {
    await ownShift(shiftId, current.employeeId);
    await put("shifts", { "Completed Items": done.join("\n") }, shiftId);
  });
  redirect("/crew");
}

export async function uploadJobPhoto(d: FormData) {
  const current = await requireCrew();
  const shiftId = v.id.parse(d.get("shift"));
  const file = d.get("photo");
  if (!(file instanceof File) || file.size === 0) throw Error("Choose a photo.");
  if (file.size > 5_000_000) throw Error("Use a photo under 5 MB.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("Use a JPEG, PNG, or WebP photo.");
  const shift = await ownShift(shiftId, current.employeeId);
  await uploadAttachment(shiftId, "Photos", {
    name: "job-" + (str(shift, "Date") || "photo") + ".jpg",
    type: file.type,
    bytes: Buffer.from(await file.arrayBuffer()),
  });
  redirect("/crew");
}
