"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function AdminGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (isPending) return;
    if (pathname === "/admin/login") {
      setChecked(true);
      return;
    }
    if (!session) {
      router.replace("/admin/login");
      return;
    }
    if (session.user.role !== "admin") {
      router.replace("/account");
      return;
    }
    setChecked(true);
  }, [isPending, session, pathname, router]);

  if (pathname === "/admin/login") return <>{children}</>;
  if (isPending || !checked) {
    return (
      <main>
        <section className="admin-content">
          <p className="eyebrow dark">ROSE SAFARIS AFRICA · OPERATIONS</p>
          <h1>Checking access…</h1>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
