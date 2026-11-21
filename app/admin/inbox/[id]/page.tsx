import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getReceivedEmail, getSentEmail } from "@/lib/resend-inbox";
import { prisma } from "@/lib/prisma";
import { resolveThreadRoot } from "@/lib/email-thread";
import AdminEmailReply from "@/components/admin-email-reply";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

function extractEmailAddress(value: string) {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
}

function metadataString(metadata: unknown, key: string) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" ? value : undefined;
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
    const threadRootMessageId = resolveThreadRoot(email.message_id, email.headers);

    const customer = await prisma.customer.findUnique({
      where: { email: senderEmail },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        country: true,
        bookings: {
          select: {
            id: true,
            reference: true,
            status: true,
            quoteId: true,
            balanceMinor: true,
            currency: true,
          },
          orderBy: { createdAt: "desc" },
          take: 5,
        },
        enquiries: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            destinations: true,
            quotes: {
              select: {
                id: true,
                status: true,
                booking: { select: { id: true, reference: true } },
              },
              orderBy: { createdAt: "desc" },
              take: 3,
            },
          },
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

    const threadEvents = await prisma.auditLog.findMany({
      where: {
        entityType: "INBOX_EMAIL",
        action: { in: ["INBOX_EMAIL_RECEIVED", "INBOX_REPLY_SENT"] },
      },
      orderBy: { createdAt: "asc" },
      take: 250,
      select: {
        id: true,
        action: true,
        entityId: true,
        metadata: true,
        createdAt: true,
      },
    });

    const relatedEvents = threadEvents.filter((event) => {
      const eventRoot = metadataString(event.metadata, "threadRootMessageId");
      const eventMessageId = metadataString(event.metadata, "messageId");
      return (
        (threadRootMessageId && eventRoot === threadRootMessageId) ||
        (email.message_id && eventMessageId === email.message_id) ||
        event.entityId === id
      );
    });

    const threadItems = await Promise.all(
      relatedEvents.map(async (event) => {
        const resendEmailId =
          metadataString(event.metadata, "resendEmailId") ??
          (event.action === "INBOX_EMAIL_RECEIVED" ? event.entityId : undefined);

        try {
          if (event.action === "INBOX_EMAIL_RECEIVED") {
            const item = await getReceivedEmail(resendEmailId!);
            return {
              id: event.id,
              direction: "inbound" as const,
              date: item.created_at,
              from: item.from,
              to: item.to.join(", "),
              subject: item.subject || "(No subject)",
              text: item.text || "This message has no plain-text body.",
            };
          }

          if (resendEmailId) {
            const item = await getSentEmail(resendEmailId);
            return {
              id: event.id,
              direction: "outbound" as const,
              date: item.created_at,
              from: item.from,
              to: item.to.join(", "),
              subject: item.subject || "(No subject)",
              text: item.text || "This sent message has no plain-text body.",
            };
          }
        } catch (threadError) {
          console.error("Admin inbox thread item error", threadError);
        }

        return {
          id: event.id,
          direction: event.action === "INBOX_EMAIL_RECEIVED" ? ("inbound" as const) : ("outbound" as const),
          date: event.createdAt.toISOString(),
          from: event.action === "INBOX_EMAIL_RECEIVED" ? "Customer" : "Rose Safaris Africa",
          to: event.action === "INBOX_EMAIL_RECEIVED" ? "Rose Safaris Africa" : senderEmail,
          subject: metadataString(event.metadata, "subject") || "(No subject)",
          text: "Message content is unavailable.",
        };
      }),
    );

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
            {email.message_id ? <p><strong>Message-ID</strong>{email.message_id}</p> : null}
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

              {customer.enquiries.length ? (
                <div className="email-related-list">
                  <strong>Journey pipeline</strong>
                  {customer.enquiries.map((enquiry) => (
                    <div className="email-related-item" key={enquiry.id}>
                      <div>
                        <span>{enquiry.destinations.join(" · ") || "Custom journey"}</span>
                        <small>{enquiry.status} · {formatDate(enquiry.createdAt.toISOString())}</small>
                      </div>
                      <Link href={`/admin/quotes?enquiry=${encodeURIComponent(enquiry.id)}`}>Open enquiry →</Link>
                    </div>
                  ))}
                </div>
              ) : null}

              {customer.bookings.length ? (
                <div className="email-related-list">
                  <strong>Bookings</strong>
                  {customer.bookings.map((booking) => (
                    <div className="email-related-item" key={booking.id}>
                      <div>
                        <span>{booking.reference}</span>
                        <small>{booking.status} · {booking.currency} {(booking.balanceMinor / 100).toFixed(2)} balance</small>
                      </div>
                      <Link href={`/admin/bookings/${encodeURIComponent(booking.id)}`}>Open booking →</Link>
                    </div>
                  ))}
                </div>
              ) : null}

              {customer.enquiries.some((enquiry) => enquiry.quotes.some((quote) => quote.status === "ACCEPTED" && !quote.booking)) ? (
                <div className="email-related-list">
                  <strong>Ready for booking</strong>
                  {customer.enquiries.flatMap((enquiry) => enquiry.quotes.filter((quote) => quote.status === "ACCEPTED" && !quote.booking).map((quote) => (
                    <div className="email-related-item" key={quote.id}>
                      <div>
                        <span>Accepted quote</span>
                        <small>Ready to convert into a booking</small>
                      </div>
                      <Link href={`/admin/bookings?quote=${encodeURIComponent(quote.id)}`}>Create booking →</Link>
                    </div>
                  )))}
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

          <section className="email-thread">
            <div className="email-thread-heading">
              <div>
                <p className="eyebrow dark">CORRESPONDENCE</p>
                <h2>Conversation history.</h2>
              </div>
              <span>{threadItems.length} message{threadItems.length === 1 ? "" : "s"}</span>
            </div>

            {threadItems.length ? (
              <div className="email-thread-list">
                {threadItems.map((item) => (
                  <article className={`email-thread-item ${item.direction}`} key={item.id}>
                    <div className="email-thread-meta">
                      <strong>{item.direction === "inbound" ? "Customer" : "Rose Safaris Africa"}</strong>
                      <span>{formatDate(item.date)}</span>
                    </div>
                    <p><strong>From:</strong> {item.from}</p>
                    <p><strong>To:</strong> {item.to}</p>
                    <h3>{item.subject}</h3>
                    <pre>{item.text}</pre>
                  </article>
                ))}
              </div>
            ) : (
              <p className="email-thread-empty">No additional messages have been linked to this conversation yet.</p>
            )}
          </section>

          {email.attachments?.length ? (
            <section className="email-attachments">
              <p className="eyebrow dark">ATTACHMENTS</p>
              {email.attachments.map((attachment) => (
                <div className="attachment-row" key={attachment.id}>
                  <span>{attachment.filename}</span>
                  <span>{attachment.content_type}{attachment.size ? ` · ${Math.round(attachment.size / 1024)} KB` : ""}</span>
                  <Link href={`/api/admin/inbox/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachment.id)}`} target="_blank">
                    Open
                  </Link>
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
