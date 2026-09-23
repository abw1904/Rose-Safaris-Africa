"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function AdminSignOut() {
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    await authClient.signOut();
    window.location.href = "/admin/login";
  }

  return (
    <button type="button" className="admin-signout" onClick={signOut} disabled={loading}>
      {loading ? "Signing out…" : "Sign out"}
    </button>
  );
}
