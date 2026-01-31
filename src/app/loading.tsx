import Image from "next/image";

export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-fade-in-down">
          <Image src="/logo.svg" alt="Loading" width={64} height={64} />
        </div>
      </div>
    </div>
  );
}
