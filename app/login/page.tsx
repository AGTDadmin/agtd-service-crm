import { signIn } from "../actions";
import { session } from "@/lib/auth";
import { tryBrand } from "@/lib/brand";
import { redirect } from "next/navigation";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string; ready?: string }>;
}) {
  const current = await session();
  if (current?.kind === "crew" || current?.role === "Crew") redirect("/crew");
  if (current) redirect("/admin");
  const b = await tryBrand();
  const query = await searchParams;
  return (
    <main
      className="login"
      style={{ "--brand": b.color } as React.CSSProperties}
    >
      <form className="card stack" action={signIn}>
        <strong className="eyebrow">{b.name}</strong>
        <h1>Office sign in</h1>
        {query.ready && (
          <p role="status">Your password is saved. Sign in with your email and new password.</p>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {query.failed && (
          <p role="alert">
            Sign-in failed. Check your details or try again later.
          </p>
        )}
        <button>Sign in</button>
      </form>
    </main>
  );
}
