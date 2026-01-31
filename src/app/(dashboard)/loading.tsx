import Image from "next/image";

export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-fade-in-down">
          <Image src="/logo.svg" alt="Loading" width={270} height={270} />
        </div>
      </div>
    </div>
  );
}
