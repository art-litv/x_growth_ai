import Image from "next/image";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:min-h-screen">
        <div className="absolute inset-0 bg-[linear-gradient(145deg,rgba(255,255,255,0.2)_0%,rgba(58,106,198,0.95)_38%,rgba(18,37,86,0.95)_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(255,255,255,0.28),transparent_32%),radial-gradient(circle_at_80%_28%,rgba(255,255,255,0.16),transparent_28%),radial-gradient(circle_at_35%_80%,rgba(14,26,63,0.58),transparent_34%)]" />
        <div className="relative flex w-full flex-col justify-between p-8 sm:p-10 lg:p-14">
          <div className="max-w-md space-y-4">
            <p className="text-sm font-medium uppercase tracking-[0.28em] text-primary-foreground/70">
              Built for X creators
            </p>
            <h1 className="max-w-sm text-4xl font-semibold tracking-tight sm:text-5xl">
              Your X presence on autopilot
            </h1>
            <p className="max-w-md text-sm leading-6 text-primary-foreground/80 sm:text-base">
              Commeta is your personal SMM manager for X (Twitter) that learns
              your voice, automates your content, and grows your presence.
            </p>
          </div>

          <div className="space-y-4">
            <Image
              src="/logo_full.svg"
              alt="MB Aiso App"
              width={220}
              height={56}
              priority
            />
            <p className="text-sm text-primary-foreground/75">
              © 2026 MB Aiso App. All rights reserved.
            </p>
          </div>
        </div>
      </section>

      <section className="flex min-h-screen items-center justify-center px-6 py-10 sm:px-10 lg:min-h-0 lg:justify-end lg:px-16 xl:px-24">
        <div className="w-full max-w-md">{children}</div>
      </section>
    </div>
  );
}
