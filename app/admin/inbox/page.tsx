import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { listReceivedEmails } from "@/lib/resend-inbox";
import { prisma } from "@/lib/prisma";
import styles from "./inbox.module.css";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

export default async function AdminInboxPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/admin/login");
  if (session.user.role !== "admin") redirect("/account");

  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";

  let emails: Awaited<ReturnType<typeof listReceivedEmails>>["data"] = [];
  let error = false;
  let errorMessage = "";

  try {
    emails = (await listReceivedEmails(50)).data;
  } catch (err) {
    console.error("Admin inbox page error", err);
    error = true;
    errorMessage = err instanceof Error ? err.message : "UNKNOWN_INBOX_ERROR";
  }

  const emailIds = emails.map((email) => email.id);
  const viewed = emailIds.length
    ? await prisma.auditLog.findMany({ where: { entityType: "INBOX_EMAIL", action: "INBOX_EMAIL_VIEWED", entityId: { in: emailIds } }, select: { entityId: true } })
    : [];
  const readIds = new Set(viewed.map((entry) => entry.entityId));
  const filteredEmails = query
    ? emails.filter((email) => [email.from, email.subject, email.to.join(" ")].join(" ").toLowerCase().includes(query))
    : emails;
  const unreadCount = emails.filter((email) => !readIds.has(email.id)).length;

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
          Incoming messages received through Resend. Read, match, reply and manage customer correspondence from one operations workspace.
        </p>
        <div className={styles.stats}><strong>{emails.length}</strong><span>received</span><strong>{unreadCount}</strong><span>unread</span></div>
        {!error && emails.length ? <form className={styles.search} method="get"><input name="q" defaultValue={params.q ?? ""} placeholder="Search sender, subject or recipient" aria-label="Search inbox" /><button type="submit">Search</button>{query ? <Link href="/admin/inbox">Clear</Link> : null}</form> : null}

        {error ? (
          <div className="empty-state">
            <span>INBOX CONNECTION</span>
            <h2>Email receiving needs attention.</h2>
            <p>
              The operations inbox could not retrieve received correspondence right now.
              Check the email provider connection and inbound receiving configuration,
              then reload this workspace. No customer messages have been removed.
            </p>
            <details className="admin-error-details">
              <summary>Technical diagnostic</summary>
              <code>{errorMessage || "UNKNOWN_INBOX_ERROR"}</code>
            </details>
            <div className="admin-error-actions">
              <a className="admin-action-link" href="/admin/inbox">Retry inbox →</a>
              <span>Provider connection required</span>
            </div>
          </div>
        ) : !filteredEmails.length ? (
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
            {filteredEmails.map((email) => { const isRead = readIds.has(email.id); return (
              <Link href={`/admin/inbox/${encodeURIComponent(email.id)}`} className={`inbox-row ${isRead ? "" : styles.unread}`} key={email.id}>
                <div className="inbox-row-main">
                  <span className="inbox-from">{!isRead ? <i className={styles.dot} aria-label="Unread" /> : null}{email.from}</span>
                  <h2>{email.subject || "(No subject)"}</h2>
                  <p>To: {email.to.join(", ")}</p>
                </div>
                <div className="inbox-row-meta">
                  <span>{formatDate(email.created_at)}</span>
                  <b>{email.attachments?.length ? `${email.attachments.length} attachment${email.attachments.length === 1 ? "" : "s"}` : "Open →"}</b>
                </div>
              </Link>
            )})}
          </div>
        )}
      </section>
    </main>
  );
}
