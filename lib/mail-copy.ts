import { missingKeyCopy } from "./secret-box";

export const lockedCopy =
  "Email is saved but the server could not unlock it. Check EMAIL_ENCRYPTION_KEY, then try again.";

export const microsoftReauthCopy =
  "Microsoft sign-in expired. Press Sign in with Microsoft again to send email.";

export function microsoftReasonCopy(reason: string | undefined) {
  if (reason === "denied")
    return "Microsoft sign-in was cancelled. A GoDaddy Microsoft 365 tenant often needs an admin to grant consent before info@cleaninglagrange.com can sign in. Then press Sign in with Microsoft again.";
  if (reason === "state")
    return "That Microsoft sign-in expired. Press Sign in with Microsoft again.";
  if (reason === "token")
    return "Microsoft did not finish sign-in. Press Sign in with Microsoft again.";
  if (reason === "profile")
    return "Microsoft signed in, but the office could not read the mailbox address. Try again with info@cleaninglagrange.com.";
  if (reason === "config")
    return "Microsoft sign-in is not set up on the server yet. Add MS_CLIENT_ID, MS_CLIENT_SECRET, and MS_REDIRECT_URI, then restart.";
  if (reason === "key") return missingKeyCopy;
  if (reason === "consent")
    return "Admin consent was granted. Press Sign in with Microsoft and choose info@cleaninglagrange.com.";
  return "";
}

export const envFallbackCopy =
  "The business mailbox is not connected in Settings. Sends still use the server email setup until an admin connects it.";

export const disconnectedCopy =
  "Email is not connected. Sending marks this as sent and does not email the customer. An admin can connect email in Settings.";

export const smtpAuthHint =
  "Microsoft 365 mailboxes bought through GoDaddy often have SMTP AUTH turned off. Turn on SMTP AUTH for this mailbox in the Microsoft 365 admin center, then try again.";

export const questionSavedCopy = "Your question was saved. Josh will see it.";

export const questionSentCopy = "Your question was emailed. Josh will see it.";

export const questionSavedAfterFailureCopy =
  "Email could not be sent, so the question was saved. Josh will see it.";

export const connectedBannerCopy =
  "Email is connected. A test message was sent to the mailbox address.";

export function helpAskedCopy(asked: string | undefined) {
  if (asked === "sent") return questionSentCopy;
  if (asked === "saved") return questionSavedCopy;
  if (asked === "kept") return questionSavedAfterFailureCopy;
  return "";
}
