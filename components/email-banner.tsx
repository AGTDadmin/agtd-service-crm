import { emailHold, emailNotice } from "@/lib/email";

export function EmailBanner() {
  const text = emailHold() || emailNotice();
  if (!text) return null;
  return (
    <p className={emailHold() ? "banner bad" : "banner"} role="status">
      {text}
    </p>
  );
}
