"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth/auth-guard";

function RedirectToServer() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/server");
  }, [router]);

  return null;
}

export default function Page() {
  return <AuthGuard>{() => <RedirectToServer />}</AuthGuard>;
}
