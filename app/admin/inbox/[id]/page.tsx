import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getReceivedEmail } from "@/lib/resend-inbox";
import { prisma } from "@/lib/prisma";
import AdminEmailReply from "@/components/admin-email-reply";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(value));
}

function extractEmailAddress(value: string) {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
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
    const senderEmail = extractEmailAddress(email.reply_to?.[0] ?? email.from);

    const customer = await prisma.customer.findUnique({
      where: { email: senderEmail },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        country: true,
        bookings: {
          select: { id: true, reference: true, status: true },
          orderBy: { createdAt: "desc" },
          take: 5,
        },
        enquiries: {
          select: { id: true, status: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: session.user.id,
        action: "INBOX_EMAIL_VIEWED",
        entityType: "INBOX_EMAIL",
        entityId: id,
        metadata: { senderEmail, subject: email.subject || null },
      },
    });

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

          {customer ? (
            <aside className="email-customer-card">
              <p className="eyebrow dark">CUSTOMER MATCH</p>
              <h2>{customer.name}</h2>
              <p>{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p>
              {customer.country ? <p>{customer.country}</p> : null}
              <div className="email-customer-links">
                <span>{customer.enquiries.length} recent enquiries</span>
                <span>{customer.bookings.length} recent bookings</span>
              </div>
              {customer.bookings.length ? (
                <div className="email-related-list">
                  <strong>Bookings</strong>
                  {customer.bookings.map((booking) => (
                    <span key={booking.id}>{booking.reference} · {booking.status}</span>
                  ))}
                </div>
              ) : null}
            </aside>
          ) : (
            <aside className="email-customer-card">
              <p className="eyebrow dark">CUSTOMER MATCH</p>
              <h2>No registered customer match</h2>
              <p>This sender has not been matched to a Rose Safaris customer record.</p>
            </aside>
          )}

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

          <AdminEmailReply emailId={id} recipient={senderEmail} subject={email.subject || "Rose Safaris Africa"} />
        </section>
      </main>
    );
  } catch (error) {
    console.error("Admin inbox email page error", error);
    notFound();
  }
}
