"use client";

import { usePathname } from "next/navigation";
import SiteFooter from "@/components/site-footer";

export default function AdminAwareSiteFooter() {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <SiteFooter />;
}
