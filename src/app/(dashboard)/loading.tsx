import { Loader2Icon } from "lucide-react";

export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-spin">
          <Loader2Icon className="text-primary w-28 h-28" />
        </div>
      </div>
    </div>
  );
}
