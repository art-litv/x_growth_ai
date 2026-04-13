import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type LoaderProps = {
  className?: string;
};

export function Loader({ className }: LoaderProps) {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn("size-14 shrink-0 animate-spin text-primary", className)}
      strokeWidth={1.75}
    />
  );
}
