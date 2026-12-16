import type { Metadata } from "next";
import AdminGuard from "@/components/admin-guard";
import AdminSidebar from "@/components/admin-sidebar";
import "./admin.css";

export const metadata: Metadata = {
  title: "Operations | Rose Safaris Africa",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminGuard>
      <div className="admin-shell">
        <AdminSidebar />
        <div className="admin-shell-content">{children}</div>
      </div>
    </AdminGuard>
  );
}
