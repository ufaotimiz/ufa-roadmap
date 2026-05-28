"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  signInWithEmail,
  signInWithOAuth,
  signUpWithEmail,
  type AuthState,
} from "@/features/auth/server/actions";

type Mode = "signin" | "signup";

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/app";
  const [mode, setMode] = useState<Mode>("signin");

  const action = mode === "signin" ? signInWithEmail : signUpWithEmail;
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    action,
    null,
  );

  return (
    <div className="w-full max-w-sm space-y-6">
      <header className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          {mode === "signin" ? "Entrar" : "Criar conta"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {mode === "signin"
            ? "Bem-vindo de volta ao Roadmap."
            : "Comece a mapear suas ideias em segundos."}
        </p>
      </header>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="voce@exemplo.com"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Senha</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            required
            minLength={8}
            placeholder="••••••••"
          />
        </div>

        {state?.error && (
          <p className="text-sm text-destructive">{state.error}</p>
        )}
        {state?.success && (
          <p className="text-sm text-emerald-600 dark:text-emerald-400">
            {state.success}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={pending}>
          {pending
            ? "Aguarde…"
            : mode === "signin"
              ? "Entrar"
              : "Criar conta"}
        </Button>
      </form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">ou</span>
        </div>
      </div>

      <div className="space-y-2">
        <form
          action={async () => {
            await signInWithOAuth("google", next);
          }}
        >
          <Button type="submit" variant="outline" className="w-full">
            Continuar com Google
          </Button>
        </form>
        <form
          action={async () => {
            await signInWithOAuth("github", next);
          }}
        >
          <Button type="submit" variant="outline" className="w-full">
            Continuar com GitHub
          </Button>
        </form>
      </div>

      <p className="text-center text-sm text-muted-foreground">
        {mode === "signin" ? (
          <>
            Não tem conta?{" "}
            <button
              type="button"
              className="font-medium text-foreground underline-offset-4 hover:underline"
              onClick={() => setMode("signup")}
            >
              Criar conta
            </button>
          </>
        ) : (
          <>
            Já tem conta?{" "}
            <button
              type="button"
              className="font-medium text-foreground underline-offset-4 hover:underline"
              onClick={() => setMode("signin")}
            >
              Entrar
            </button>
          </>
        )}
      </p>
    </div>
  );
}
