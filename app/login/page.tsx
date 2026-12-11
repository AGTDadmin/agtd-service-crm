import { signIn } from "../actions";
import { authenticated } from "@/lib/auth";
import { tryBrand } from "@/lib/brand";
import { redirect } from "next/navigation";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
}) {
  if (await authenticated()) redirect("/admin");
  const b = await tryBrand();
  return (
    <main
      className="login"
      style={{ "--brand": b.color } as React.CSSProperties}
    >
      <form className="card stack" action={signIn}>
        <strong className="eyebrow">{b.name}</strong>
        <h1>Owner sign in</h1>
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
        {(await searchParams).failed && (
          <p role="alert">
            Sign-in failed. Check your details or try again later.
          </p>
        )}
        <button>Sign in</button>
      </form>
    </main>
  );
}
