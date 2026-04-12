import { OrbitLoader } from "@/components/ui/orbit-loader";

export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
      <div className="flex flex-col items-center gap-4">
        <OrbitLoader className="h-28 w-28 text-primary" />
      </div>
    </div>
  );
}
