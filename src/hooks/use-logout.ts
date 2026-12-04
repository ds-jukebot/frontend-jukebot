"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { logoutSession } from "@/lib/auth";

export function useLogout() {
  const router = useRouter();

  return useCallback(async () => {
    await logoutSession();
    router.replace("/login");
  }, [router]);
}
