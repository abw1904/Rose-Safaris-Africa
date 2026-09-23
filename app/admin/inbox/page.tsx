import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { listReceivedEmails } from "@/lib/resend-inbox";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function AdminInboxPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/admin/login");
  if (session.user.role !== "admin") redirect("/account");

  let emails: Awaited<ReturnType<typeof listReceivedEmails>>["data"] = [];
  let error = false;

  try {
    emails = (await listReceivedEmails(50)).data;
  } catch (err) {
    console.error("Admin inbox page error", err);
    error = true;
  }

  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
        <span className="admin-label">OPERATIONS · INBOX</span>
        <div className="admin-nav-actions">
          <Link className="text-link dark-link" href="/admin">Dashboard →</Link>
        </div>
      </nav>

      <section className="admin-content">
        <p className="eyebrow dark">ROSE SAFARIS AFRICA · INBOX</p>
        <h1>Booking<br/><em>correspondence.</em></h1>
        <p className="admin-intro">
          Incoming messages received through Resend. Open a message to read its
          contents and attachment metadata.
        </p>

        {error ? (
          <div className="empty-state">
            <span>INBOX UNAVAILABLE</span>
            <h2>Connect Resend receiving.</h2>
            <p>
              The application could not read received emails from Resend. Confirm
              RESEND_API_KEY and that inbound receiving is configured for the domain.
            </p>
          </div>
        ) : !emails?.length ? (
          <div className="empty-state">
            <span>NO RECEIVED EMAILS</span>
            <h2>Your inbox is clear.</h2>
            <p>
              Once Resend receives a message for the configured inbound address,
              it will appear here.
            </p>
          </div>
        ) : (
          <div className="inbox-list">
            {emails.map((email) => (
              <Link href={`/admin/inbox/${encodeURIComponent(email.id)}`} className="inbox-row" key={email.id}>
                <div className="inbox-row-main">
                  <span className="inbox-from">{email.from}</span>
                  <h2>{email.subject || "(No subject)"}</h2>
                  <p>To: {email.to.join(", ")}</p>
                </div>
                <div className="inbox-row-meta">
                  <span>{formatDate(email.created_at)}</span>
                  <b>{email.attachments?.length ? `${email.attachments.length} attachment${email.attachments.length === 1 ? "" : "s"}` : "Open →"}</b>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
