"use client";

import React from "react";
import Link from "next/link";

/** The plain, centered page used by sign-in, sign-up and their follow-up steps. */
export function AuthCentered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-5 py-12 text-slate-950">
      <div className="w-full max-w-[440px]">
        <Link href="/" className="mx-auto mb-10 block w-fit rounded text-2xl font-extrabold tracking-tight text-blue-600">
          MakeChurchEazy
        </Link>
        {children}
      </div>
    </main>
  );
}
