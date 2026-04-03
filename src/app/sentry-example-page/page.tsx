"use client";

import * as Sentry from "@sentry/nextjs";

export default function SentryExamplePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-2xl font-bold">Sentry Example Page</h1>
      <p className="text-muted-foreground">
        Click the button below to throw a test error and verify Sentry is
        working.
      </p>
      <button
        className="rounded-md bg-red-600 px-4 py-2 text-white hover:bg-red-700"
        onClick={() => {
          throw new Error("Sentry frontend test error — delete me");
        }}
      >
        Throw Client Error
      </button>
      <button
        className="rounded-md bg-orange-600 px-4 py-2 text-white hover:bg-orange-700"
        onClick={async () => {
          const res = await fetch("/api/sentry-example-api");
          const data = await res.json();
          alert(JSON.stringify(data));
        }}
      >
        Trigger Server Error
      </button>
      <button
        className="rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        onClick={() => {
          Sentry.captureException(
            new Error("Sentry manual capture test — delete me")
          );
          alert("Error sent to Sentry via captureException!");
        }}
      >
        Manual captureException
      </button>
    </div>
  );
}
