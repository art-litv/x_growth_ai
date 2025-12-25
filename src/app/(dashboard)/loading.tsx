import { Spinner } from "@/components/ui/spinner";

export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
      <div className="flex flex-col items-center gap-4">
        <Spinner variant="default" size={48} />
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    </div>
  );
}

