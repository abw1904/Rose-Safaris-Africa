"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { authClient } from "@/lib/auth-client";

type SiteNavProps = {
  variant?: "full" | "back";
  backHref?: string;
  backLabel?: string;
};

export default function SiteNav({
  variant = "full",
  backHref = "/",
  backLabel = "← Home",
}: SiteNavProps) {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  const isAdmin = !isPending && session?.user.role === "admin";
  const accountReady = !isPending;

  return (
    <nav className="nav solid">
      <Link className="brand" href="/">
        ROSE <span>SAFARIS AFRICA</span>
      </Link>

      {variant === "full" ? (
        <div className="navlinks">
          <Link href="/experiences">Experiences</Link>
          <Link href="/journey">Design your journey</Link>
        </div>
      ) : (
        <Link className="text-link dark-link" href={backHref}>
          {backLabel}
        </Link>
      )}

      <div className="navlinks">
        {isAdmin ? (
          <Link className="text-link dark-link" href="/admin">
            Operations dashboard
          </Link>
        ) : (
          <Link className="text-link dark-link" href="/account">
            My Journey
          </Link>
        )}

        {session ? (
          <button
            type="button"
            className="text-button"
            onClick={async () => {
              await authClient.signOut();
              window.location.href = "/";
            }}
          >
            Sign out
          </button>
        ) : null}
      </div>

      {accountReady && !isAdmin && variant === "full" ? (
        <Link className="navcta" href="/journey">
          Plan my journey
        </Link>
      ) : null}

      {accountReady && !isAdmin && variant === "back" && !session && (
        <Link className="navcta" href="/journey">
          Plan my journey
        </Link>
      )}

      {isPending ? <span className="sr-only" role="status">Checking account</span> : null}
    </nav>
  );
}