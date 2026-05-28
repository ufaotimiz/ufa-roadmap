import { Suspense } from "react";

import { LoginForm } from "@/features/auth/components/LoginForm";

export const metadata = {
  title: "Entrar — Roadmap",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
