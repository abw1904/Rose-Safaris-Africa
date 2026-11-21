"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AdminListControls from "@/components/admin-list-controls";

type Allocation = {
  id: string;
  paymentId: string;
  amountMinor: number;
  currency: string;
  providerTransactionReference: string;
  providerRefundId?: string | null;
  providerStatus?: string | null;
  status: string;
  processedAt?: string | null;
  createdAt: string;
};

type Refund = {
  id: string;
  amountMinor: number;
  currency: string;
  provider: string;
  reference: string;
  providerTransactionReference?: string | null;
  providerRefundId?: string | null;
  providerStatus?: string | null;
  status: string;
  processedAt?: string | null;
  createdAt: string;
  allocations?: Allocation[];
};

type Item = {
  id: string;
  status: string;
  reason?: string | null;
  policyVersion: string;
  requestedAt: string;
  approvedRefundMinor?: number | null;
  assessedChargeMinor?: number | null;
  reviewNotes?: string | null;
  policyAssessment?: {
    daysUntilTravel: number;
    chargePercent: number;
    policyBand: string;
    paidMinor: number;
    assessedChargeMinor: number;
    recommendedRefundMinor: number;
  } | null;
  refund?: Refund | null;
  booking: {
    id: string;
    reference: string;
    status: string;
    totalMinor: number;
    balanceMinor: number;
    currency: string;
    travelStart?: string | null;
    customer: { name: string; email: string };
  };
};

const REFUND_ACTIONABLE_STATUSES = new Set([
  "PENDING",
  "PROCESSING",
  "NEEDS_ATTENTION",
  "FAILED",
]);

const statusLabel = (status: string) =>
  status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const statusTone = (status: string) => {
  if (["APPROVED", "DECLINED", "FAILED", "NEEDS_ATTENTION"].includes(status)) return "danger";
  if (["REFUNDED", "PROCESSED"].includes(status)) return "success";
  if (["REQUESTED", "UNDER_REVIEW", "PENDING", "PROCESSING"].includes(status)) return "warning";
  return "neutral";
};

export default function Cancellations() {
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState("");
  const [busyRefundId, setBusyRefundId] = useState<string | null>(null);
  const [pagination,setPagination]=useState({total:0,page:1,pageSize:25,range:"7d",sort:"newest"});
  const [auditByRefundId, setAuditByRefundId] = useState<Record<string, Array<{ id: string; action: string; actorUserId?: string | null; metadata?: Record<string, unknown> | null; createdAt: string }>>>({});

  const money = (n: number, currency: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n / 100);

  const load = async () => {
    const response = await fetch("/api/cancellations?" + window.location.search.replace(/^\?/,""), { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error ?? "Unable to load cancellation requests.");
      return;
    }
    const cancellations = data.cancellations ?? [];
    setItems(cancellations);
    setPagination(data.pagination ?? pagination);
    const refunds = cancellations.map((item: Item) => item.refund?.id).filter(Boolean) as string[];
    const auditEntries = await Promise.all(refunds.map(async (refundId) => {
      const auditResponse = await fetch(`/api/audit?entityType=Refund&entityId=${encodeURIComponent(refundId)}&limit=20&range=all&pageSize=20`, { cache: "no-store" });
      const auditData = await auditResponse.json();
      return [refundId, auditResponse.ok ? (auditData.events ?? []) : []] as const;
    }));
    setAuditByRefundId(Object.fromEntries(auditEntries));
  };

  useEffect(() => {
    void load();
  }, [typeof window !== "undefined" ? window.location.search : ""]);

  const attentionCount = useMemo(
    () => items.filter((item) => item.refund?.status === "NEEDS_ATTENTION").length,
    [items],
  );

  async function update(item: Item, status: string) {
    let reviewNotes = item.reviewNotes ?? "";

    if (status === "APPROVED" && item.policyAssessment) {
      reviewNotes =
        window.prompt(
          "Optional review notes. Leave blank to use the automatic policy assessment.",
          reviewNotes,
        ) || "";
    }

    const refundReference =
      status === "REFUNDED"
        ? window.prompt("Enter the bank/gateway refund reference used to process the refund:")
        : null;

    if (status === "REFUNDED" && !refundReference?.trim()) {
      setMessage("A refund reference is required before recording a processed refund.");
      return;
    }

    const response = await fetch("/api/cancellations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        status,
        reviewNotes: reviewNotes.trim() || undefined,
        refundReference: refundReference?.trim() || undefined,
      }),
    });

    const data = await response.json();
    setMessage(
      response.ok
        ? "Cancellation request updated."
        : (data.error ?? "Unable to update request."),
    );

    if (response.ok) await load();
  }

  async function initiateRefund(item: Item) {
    setBusyRefundId(item.id);
    setMessage("");

    try {
      const response = await fetch("/api/cancellations/paystack-refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancellationRequestId: item.id }),
      });
      const data = await response.json();

      setMessage(
        response.ok
          ? "Paystack refund submitted. Review the allocation ledger below for each payment."
          : (data.error ?? "Unable to initiate Paystack refund."),
      );

      if (response.ok) await load();
    } finally {
      setBusyRefundId(null);
    }
  }

  async function reconcileRefund(refund: Refund) {
    const hasProviderReference =
      Boolean(refund.providerRefundId) ||
      (refund.allocations ?? []).some((allocation) => Boolean(allocation.providerRefundId));
    if (refund.provider !== "PAYSTACK" || !hasProviderReference) {
      setMessage(
        "This refund has no Paystack refund reference available for reconciliation.",
      );
      return;
    }

    setBusyRefundId(refund.id);
    setMessage("");

    try {
      const response = await fetch("/api/cancellations/paystack-refund/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundId: refund.id }),
      });
      const data = await response.json();

      setMessage(
        response.ok
          ? `Provider status reconciled: ${data.refund?.providerStatus ?? "updated"}.`
          : (data.error ?? "Unable to reconcile the Paystack refund."),
      );

      if (response.ok) await load();
    } finally {
      setBusyRefundId(null);
    }
  }

  return (
    <main>
      <nav className="nav solid">
        <Link className="brand" href="/">
          ROSE <span>SAFARIS AFRICA</span>
        </Link>
        <Link className="text-link dark-link" href="/admin">
          ← Dashboard
        </Link>
      </nav>

      <section className="admin-content">
        <p className="eyebrow dark">CUSTOMER CARE · FINANCE OPERATIONS</p>
        <h1>Cancellations</h1>
        <p className="admin-intro">
          Review cancellation requests against policy and manage refunds from the
          internal ledger. Multi-payment refunds are shown allocation-by-allocation,
          including provider references and reconciliation state.
        </p>

        {attentionCount > 0 && (
          <p className="form-message">
            {attentionCount} refund{attentionCount === 1 ? "" : "s"} require provider-status attention.
          </p>
        )}

        {message && <p className="form-message">{message}</p>}

        <AdminListControls total={pagination.total} page={pagination.page} pageSize={pagination.pageSize} range={pagination.range} sort={pagination.sort} sortOptions={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"},{value:"status",label:"Status"}]} />
        <div className="admin-list">
          {items.length === 0 ? (
            <p>No cancellation requests.</p>
          ) : (
            items.map((item) => {
              const refund = item.refund;
              const allocations = refund?.allocations ?? [];
              const canReconcile =
                refund != null &&
                refund.provider === "PAYSTACK" &&
                REFUND_ACTIONABLE_STATUSES.has(refund.status) &&
                (Boolean(refund.providerRefundId) || allocations.some((allocation) => Boolean(allocation.providerRefundId)));
              const allocatedMinor = allocations.reduce((sum, a) => sum + a.amountMinor, 0);
              const processedMinor = allocations
                .filter((a) => a.status === "PROCESSED")
                .reduce((sum, a) => sum + a.amountMinor, 0);

              return (
                <article className="admin-list-item" key={item.id}>
                  <div>
                    <strong>{item.booking.reference} · <span className={"status-pill status-" + statusTone(item.status)}>{statusLabel(item.status)}</span></strong>
                    <p>{item.booking.customer.name} · {item.booking.customer.email}</p>
                    <p>
                      Requested {new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Nairobi"}).format(new Date(item.requestedAt))} · Policy {item.policyVersion}
                    </p>
                    {item.reason && <p>Reason: {item.reason}</p>}
                    {item.reviewNotes && <p>Notes: {item.reviewNotes}</p>}
                    {item.policyAssessment && (
                      <p>
                        Policy assessment: {item.policyAssessment.policyBand} ·{" "}
                        {item.policyAssessment.chargePercent}% charge ·{" "}
                        {item.policyAssessment.daysUntilTravel} days until travel
                      </p>
                    )}
                  </div>

                  <div>
                    <p>Total {money(item.booking.totalMinor, item.booking.currency)}</p>
                    <p>Balance {money(item.booking.balanceMinor, item.booking.currency)}</p>
                    {item.policyAssessment && (
                      <>
                        <p>Paid {money(item.policyAssessment.paidMinor, item.booking.currency)}</p>
                        <p>Policy charge {money(item.policyAssessment.assessedChargeMinor, item.booking.currency)}</p>
                        <p>Recommended refund {money(item.policyAssessment.recommendedRefundMinor, item.booking.currency)}</p>
                      </>
                    )}
                    {item.approvedRefundMinor != null && (
                      <p>Approved refund {money(item.approvedRefundMinor, item.booking.currency)}</p>
                    )}
                  </div>

                  {refund && (
                    <div className="admin-refund-panel">
                      <strong>
                        Refund · <span className={"status-pill status-" + statusTone(refund.status)}>{statusLabel(refund.status)}</span>
                        {refund.status === "NEEDS_ATTENTION" ? " · ACTION REQUIRED" : ""}
                      </strong>
                      <p>
                        {money(refund.amountMinor, refund.currency)} · {refund.provider}
                      </p>
                      <p>Internal reference: {refund.reference}</p>

                      {allocations.length > 0 ? (
                        <>
                          <p>
                            Allocation ledger: {allocations.length} payment{allocations.length === 1 ? "" : "s"} ·{" "}
                            {money(allocatedMinor, refund.currency)} allocated ·{" "}
                            {money(processedMinor, refund.currency)} processed
                          </p>
                          <div className="admin-refund-allocations">
                            {allocations.map((allocation, index) => (
                              <div className="admin-refund-allocation" key={allocation.id}>
                                <strong>
                                  Payment {index + 1} · {money(allocation.amountMinor, allocation.currency)} ·{" "}
                                  {statusLabel(allocation.status)}
                                </strong>
                                <p>Payment ID: {allocation.paymentId}</p>
                                <p>Paystack transaction: {allocation.providerTransactionReference}</p>
                                <p>
                                  Paystack refund ID:{" "}
                                  {allocation.providerRefundId ?? "Not assigned"}
                                </p>
                                <p>
                                  Provider status:{" "}
                                  {allocation.providerStatus ?? "Not yet confirmed"}
                                </p>
                                {allocation.processedAt && (
                                  <p>
                                    Processed {new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Nairobi"}).format(new Date(allocation.processedAt))}
                                  </p>
                                )}
                                {allocation.status === "NEEDS_ATTENTION" && (
                                  <p className="form-message">
                                    Provider outcome requires reconciliation before this allocation is retried.
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <>
                          {refund.providerRefundId && <p>Provider refund ID: {refund.providerRefundId}</p>}
                          {refund.providerTransactionReference && (
                            <p>Provider transaction: {refund.providerTransactionReference}</p>
                          )}
                          {refund.providerStatus && <p>Provider status: {refund.providerStatus}</p>}
                        </>
                      )}

                      {refund.processedAt && (
                        <p>Processed {new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Nairobi"}).format(new Date(refund.processedAt))}</p>
                      )}

                      {canReconcile && (
                        <button
                          className="admin-button"
                          disabled={busyRefundId === refund.id}
                          onClick={() => void reconcileRefund(refund)}
                        >
                          {busyRefundId === refund.id
                            ? "Reconciling…"
                            : refund.status === "NEEDS_ATTENTION"
                              ? "Reconcile provider status"
                              : "Refresh provider status"}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="admin-actions">
                    {item.status === "REQUESTED" && (
                      <button className="admin-button" onClick={() => void update(item, "UNDER_REVIEW")}>
                        Start review
                      </button>
                    )}

                    {(item.status === "REQUESTED" || item.status === "UNDER_REVIEW") && (
                      <>
                        <button className="admin-button" onClick={() => void update(item, "APPROVED")}>
                          Approve & cancel
                        </button>
                        <button className="text-button" onClick={() => void update(item, "DECLINED")}>
                          Decline
                        </button>
                      </>
                    )}

                    {item.status === "APPROVED" && !refund && (
                      <>
                        <button
                          className="admin-button"
                          disabled={busyRefundId === item.id}
                          onClick={() => void initiateRefund(item)}
                        >
                          {busyRefundId === item.id ? "Initiating…" : "Initiate Paystack refund"}
                        </button>
                        <button className="text-button" onClick={() => void update(item, "REFUNDED")}>
                          Record manual refund
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </main>
  );
}
