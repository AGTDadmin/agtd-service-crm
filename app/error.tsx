"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="card stack">
      <h1>We could not finish that request</h1>
      <p>Check your entries, the latest record, and the server connection.</p>
      <button onClick={reset}>Try again</button>
      <a href="/admin">Return to dashboard</a>
    </main>
  );
}
