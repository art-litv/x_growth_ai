export default function AuthLoading() {
  return (
    <div className="space-y-6 animate-in fade-in-0 slide-in-from-right-4 duration-300">
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="h-4 w-28 rounded-full bg-muted/70" />
          <div className="h-9 w-64 rounded-full bg-muted/70" />
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="h-4 w-14 rounded-full bg-muted/70" />
          <div className="h-10 w-full rounded-md bg-muted/70" />
        </div>
        <div className="space-y-2">
          <div className="h-4 w-20 rounded-full bg-muted/70" />
          <div className="h-10 w-full rounded-md bg-muted/70" />
        </div>
        <div className="h-10 w-full rounded-md bg-primary/20" />
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">
            Loading
          </span>
        </div>
      </div>

      <div className="h-10 w-full rounded-md border border-border/70 bg-muted/40" />
      <div className="mx-auto h-4 w-52 rounded-full bg-muted/60" />
    </div>
  );
}
