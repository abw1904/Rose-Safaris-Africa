"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import AdminSignOut from "@/components/admin-sign-out";

const sections = [
  {
    label: "Workspace",
    items: [
      ["Dashboard", "/admin"],
      ["Enquiries", "/admin/enquiries"],
      ["Quotes", "/admin/quotes"],
      ["Bookings", "/admin/bookings"],
    ],
  },
  {
    label: "Operations",
    items: [
      ["Suppliers", "/admin/suppliers"],
      ["Payments", "/admin/payments"],
      ["Cancellations", "/admin/cancellations"],
      ["Reconciliation", "/admin/payments/reconciliation"],
    ],
  },
  {
    label: "Control",
    items: [
      ["Inbox", "/admin/inbox"],
      ["Audit trail", "/admin/audit"],
      ["Finance exceptions", "/admin/finance-exceptions"],
    ],
  },
] as const;

export default function AdminSidebar() {
  const pathname = usePathname();
  if (pathname === "/admin/login") return null;
  const [open, setOpen] = useState(false);

  function isActive(href: string) {
    if (href === "/admin") return pathname === "/admin";
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <>
      <div className="admin-mobile-bar">
        <Link className="admin-sidebar-brand" href="/admin" onClick={() => setOpen(false)}>
          ROSE <span>SAFARIS AFRICA</span>
        </Link>
        <button
          className="admin-menu-button"
          type="button"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span />
          <span />
        </button>
      </div>

      {open && <button className="admin-sidebar-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}

      <aside className={"admin-sidebar" + (open ? " open" : "")} aria-label="Admin navigation">
        <div className="admin-sidebar-top">
          <Link className="admin-sidebar-brand" href="/admin" onClick={() => setOpen(false)}>
            ROSE <span>SAFARIS AFRICA</span>
          </Link>
          <span className="admin-sidebar-kicker">OPERATIONS CONSOLE</span>
        </div>

        <nav className="admin-sidebar-nav">
          {sections.map((section) => (
            <div className="admin-sidebar-section" key={section.label}>
              <span>{section.label}</span>
              {section.items.map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  className={isActive(href) ? "active" : ""}
                  aria-current={isActive(href) ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <i aria-hidden="true" />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <Link className="admin-sidebar-site" href="/" onClick={() => setOpen(false)}>View public website <span>↗</span></Link>
          <AdminSignOut />
        </div>
      </aside>
    </>
  );
}
