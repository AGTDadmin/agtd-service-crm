import type { OfficeLink } from "./office-rail";

const officeSections = [
  ["clients", "Clients", "clients"],
  ["agreements", "Service agreements", "agreements"],
  ["quotes", "Quotes", "quotes"],
  ["invoices", "Invoices", "invoices"],
] as const;

const staffSections = [
  ["employees", "Employees", "employees"],
  ["schedules", "Schedules", "schedules"],
  ["hours", "Hours", "hours"],
  ["payroll", "Payroll", "payroll"],
] as const;

function selected(href: string, current: string) {
  if (href === "/admin") return current === "/admin";
  return current === href || current.startsWith(href + "/");
}

export function officeLinks(
  role: "Admin" | "Manager" | "Crew",
  current: string,
): OfficeLink[] {
  const admin = role === "Admin";
  return [
    {
      href: "/admin",
      label: "Dashboard",
      icon: "dashboard",
      current: selected("/admin", current),
    },
    ...officeSections.map(([key, label, icon]) => ({
      href: "/admin/" + key,
      label,
      icon,
      current: selected("/admin/" + key, current),
    })),
    ...staffSections
      .filter(([key]) => admin || (key !== "payroll" && key !== "employees"))
      .map(([key, label, icon]) => ({
        href: "/admin/" + key,
        label,
        icon,
        current: selected("/admin/" + key, current),
      })),
    ...(role === "Admin" || role === "Manager"
      ? [
          {
            href: "/help",
            label: "Help",
            icon: "help",
            current: selected("/help", current),
          },
        ]
      : []),
    ...(admin
      ? [
          {
            href: "/settings",
            label: "Settings",
            icon: "settings",
            current: selected("/settings", current),
          },
        ]
      : []),
  ];
}
