import { setPassword } from "../actions";
import { session, setPasswordBlocked } from "@/lib/auth";
import { tryBrand } from "@/lib/brand";
import { inspectPasswordLink, invalidLinkCopy, passwordRuleCopy } from "@/lib/password-setup";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SetPassword({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; failed?: string }>;
}) {
  const current = await session();
  const query = await searchParams;
  const token = query.token || "";
  const b = await tryBrand();
  const blocked = await setPasswordBlocked();
  const person = !blocked && token ? await inspectPasswordLink(token) : null;
  if (current && !token && !query.failed) {
    if (current.kind === "crew" || current.role === "Crew") redirect("/crew");
    redirect("/admin");
  }
  return (
    <main
      className="login"
      style={{ "--brand": b.color } as React.CSSProperties}
    >
      <div className="card stack">
        <strong className="eyebrow">{b.name}</strong>
        <h1>Set your password</h1>
        {blocked || query.failed === "later" ? (
          <p role="alert">Too many tries. Wait a few minutes and try again.</p>
        ) : !person ? (
          <p role="alert">{invalidLinkCopy}</p>
        ) : (
          <form className="stack" action={setPassword}>
            <p>
              Hello {person.name}. This login is for {person.email}.
            </p>
            <input type="hidden" name="token" value={token} />
            <label>
              New password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={256}
                required
              />
            </label>
            <label>
              Confirm password
              <input
                name="confirm"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={256}
                required
              />
            </label>
            {query.failed === "password" && (
              <p role="alert">{passwordRuleCopy}</p>
            )}
            {query.failed === "link" && <p role="alert">{invalidLinkCopy}</p>}
            <button>Save password</button>
          </form>
        )}
      </div>
    </main>
  );
}
