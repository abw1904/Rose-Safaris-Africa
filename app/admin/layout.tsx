import type { Metadata } from "next";
import AdminGuard from "@/components/admin-guard";

export const metadata: Metadata = {
  title: "Operations | Rose Safaris Africa",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminGuard>{children}</AdminGuard>;
}
