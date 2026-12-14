import { requireOffice } from "@/lib/auth";
import { helpAskedCopy } from "@/lib/mail-copy";
import { get, str } from "@/lib/db";
import { helpGuide } from "@/lib/help-guide";
import { listQuestions } from "@/lib/help-store";
import { HelpGuide } from "@/components/help-guide";
import { HelpQuestionForm } from "@/components/help-question-form";
import { OfficeShell } from "@/components/office-shell";

export const dynamic = "force-dynamic";

async function viewerName(employeeId: string) {
  if (!employeeId) return "Admin";
  try {
    const person = await get("employees", employeeId);
    return str(person, "Name") || "Admin";
  } catch {
    return "Admin";
  }
}

export default async function HelpPage({
  searchParams,
}: {
  searchParams: Promise<{ asked?: string }>;
}) {
  const me = await requireOffice();
  const notice = helpAskedCopy((await searchParams).asked);
  const name = await viewerName(me.employeeId);
  const questions = me.role === "Admin" ? listQuestions() : [];
  return (
    <OfficeShell current="/help">
      <div className="stack">
        <h1>Help</h1>
        <p className="muted">
          Guides for the office. Open a topic, or search for a word such as invoice, payroll, or PIN.
        </p>
        {notice && (
          <p className="banner good" role="status">
            {notice}
          </p>
        )}
        <HelpGuide sections={helpGuide} />
        <HelpQuestionForm name={name} />
        {me.role === "Admin" && (
          <section className="card stack">
            <h2>Saved questions</h2>
            <p className="muted">
              These were saved because email was not connected, or the email could not be sent.
            </p>
            {questions.length ? (
              questions.map((question) => (
                <article key={question.id} className="listrow">
                  <div>
                    <strong>{question.name}</strong>
                    <small>
                      {question.createdAt.slice(0, 10)}
                      {question.topic ? " · " + question.topic : ""}
                    </small>
                    <p className="whitespace-pre-line">{question.message}</p>
                  </div>
                </article>
              ))
            ) : (
              <p className="empty">No saved questions yet.</p>
            )}
          </section>
        )}
      </div>
    </OfficeShell>
  );
}
