"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@ds-jukebot/ui";
import { fetchSession } from "@/lib/auth";

function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
    </svg>
  );
}

const ERROR_MESSAGES: Record<string, string> = {
  missing_discord_client_id:
    "DISCORD_CLIENT_ID est manquant dans le fichier .env du frontend.",
  missing_discord_config:
    "DISCORD_CLIENT_ID ou DISCORD_CLIENT_SECRET est manquant dans .env.",
  invalid_state: "La vérification OAuth2 a expiré ou est invalide. Réessayez.",
  token_exchange_failed: "Échec de la connexion avec Discord.",
  discord_fetch_failed:
    "Impossible de récupérer votre profil ou vos serveurs Discord.",
  oauth_unexpected_error: "Une erreur inattendue est survenue avec Discord.",
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);

  const errorCode = searchParams.get("error");
  const errorMessage = errorCode
    ? (ERROR_MESSAGES[errorCode] ?? "Erreur de connexion Discord.")
    : null;

  useEffect(() => {
    fetchSession().then((data) => {
      if (data.user) router.replace("/server");
    });
  }, [router]);

  const handleLogin = () => {
    setIsLoading(true);
    window.location.href = "/api/auth/discord";
  };

  return (
    <div className="bg-background text-foreground flex min-h-screen items-center justify-center p-4">
      <div className="bg-card flex w-full max-w-md flex-col items-center rounded-2xl border p-8 text-center shadow-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/jukebot-logo.png"
          alt="Jukebot"
          className="mb-4 size-16 rounded-2xl object-contain"
        />

        <h1 className="text-2xl font-bold tracking-tight">
          Bienvenue sur Jukebot
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Connectez votre compte Discord pour accéder à vos serveurs et gérer la
          musique en direct.
        </p>

        {errorMessage && (
          <div className="border-destructive/40 bg-destructive/10 text-destructive mt-4 w-full rounded-lg border px-3 py-2 text-xs">
            {errorMessage}
          </div>
        )}

        <Button
          onClick={handleLogin}
          disabled={isLoading}
          className="mt-6 h-11 w-full bg-[#5865F2] text-white hover:bg-[#4752C4]"
        >
          {isLoading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <DiscordIcon className="size-5" />
          )}
          {isLoading
            ? "Redirection vers Discord..."
            : "Se connecter avec Discord"}
        </Button>

        <p className="text-muted-foreground mt-5 text-xs">
          Vous serez redirigé vers Discord pour autoriser l&apos;accès à vos
          serveurs.
        </p>
      </div>
    </div>
  );
}

export function DiscordLoginView() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
