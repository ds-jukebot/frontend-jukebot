"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { fetchSession } from "@/lib/auth";

export default function Page() {
  const router = useRouter();

  useEffect(() => {
    fetchSession().then((data) => {
      router.replace(data.user ? "/server" : "/login");
    });
  }, [router]);

  return null;
}
