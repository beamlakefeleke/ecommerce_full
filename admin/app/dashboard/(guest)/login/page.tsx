import { Suspense } from "react";

import { generateMeta } from "@/lib/utils";
import Logo from "@/components/layout/logo";
import { LoginForm } from "./login-form";

export function generateMetadata() {
  return generateMeta({
    title: "Sign in",
    description: "Sign in to the addismart admin dashboard.",
    canonical: "/login"
  });
}

export default function LoginPage() {
  return (
    <div className="bg-muted/30 flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">addismart Admin</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Sign in to manage the marketplace
            </p>
          </div>
        </div>

        <div className="bg-background rounded-xl border p-6 shadow-sm">
          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>
        </div>

        <p className="text-muted-foreground text-center text-xs">
          Protected area. Access is limited to authorised staff.
        </p>
      </div>
    </div>
  );
}
