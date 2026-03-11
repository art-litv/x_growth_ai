import { ThemeLogo } from "@/components/ui/theme-logo";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-8 text-center">
        <div className="flex justify-center">
          <ThemeLogo width={160} height={50} />
        </div>

        <div className="space-y-4">
          <div className="rounded-full bg-violet-500/15 p-3 w-fit mx-auto">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-violet-500"
            >
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Open Beta Has Ended
          </h1>

          <p className="text-muted-foreground leading-relaxed">
            Thank you to everyone who participated in the open beta! Your
            feedback and support have been invaluable in shaping Commeta.
          </p>

          <div className="rounded-lg border border-border bg-card p-4 mt-6">
            <p className="text-sm font-medium text-foreground">
              The official release is coming in early April.
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Stay tuned — we can&apos;t wait to share what we&apos;ve been building.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
