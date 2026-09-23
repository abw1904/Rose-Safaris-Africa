import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getReceivedEmail } from "@/lib/resend-inbox";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function AdminInboxEmailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/admin/login");
  if (session.user.role !== "admin") redirect("/account");

  const { id } = await params;

  try {
    const email = await getReceivedEmail(id);

    return (
      <main>
        <nav className="nav solid">
          <Link className="brand" href="/">ROSE <span>SAFARIS AFRICA</span></Link>
          <span className="admin-label">OPERATIONS · INBOX</span>
          <div className="admin-nav-actions">
            <Link className="text-link dark-link" href="/admin/inbox">← Inbox</Link>
          </div>
        </nav>

        <section className="admin-content inbox-detail">
          <p className="eyebrow dark">RECEIVED EMAIL</p>
          <h1>{email.subject || "(No subject)"}</h1>

          <div className="email-meta">
            <p><strong>From</strong>{email.from}</p>
            <p><strong>To</strong>{email.to.join(", ")}</p>
            {email.cc?.length ? <p><strong>CC</strong>{email.cc.join(", ")}</p> : null}
            {email.reply_to?.length ? <p><strong>Reply-To</strong>{email.reply_to.join(", ")}</p> : null}
            <p><strong>Received</strong>{formatDate(email.created_at)}</p>
          </div>

          <article className="email-body">
            <pre>{email.text || "This message has no plain-text body."}</pre>
          </article>

          {email.attachments?.length ? (
            <section className="email-attachments">
              <p className="eyebrow dark">ATTACHMENTS</p>
              {email.attachments.map((attachment) => (
                <div className="attachment-row" key={attachment.id}>
                  <span>{attachment.filename}</span>
                  <span>{attachment.content_type}{attachment.size ? ` · ${Math.round(attachment.size / 1024)} KB` : ""}</span>
                </div>
              ))}
            </section>
          ) : null}
        </section>
      </main>
    );
  } catch (error) {
    console.error("Admin inbox email page error", error);
    notFound();
  }
}
