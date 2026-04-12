import { cn } from "@/lib/utils";

type OrbitLoaderProps = {
  className?: string;
};

export function OrbitLoader({ className }: OrbitLoaderProps) {
  return (
    <svg
      viewBox="0 0 50 50"
      aria-hidden="true"
      className={cn("size-14 shrink-0 text-primary", className)}
    >
      <circle
        cx="25"
        cy="25"
        r="20"
        stroke="currentColor"
        strokeWidth="1"
        fill="none"
      />
      <circle
        cx="25"
        cy="25"
        r="15"
        stroke="currentColor"
        strokeWidth="1"
        fill="none"
      />
      <circle r="2" fill="currentColor">
        <animateMotion
          dur="3s"
          repeatCount="indefinite"
          path="M25,5 A20,20 0 1,1 25,45 A20,20 0 1,1 25,5"
        />
      </circle>
      <circle r="2" fill="currentColor">
        <animateMotion
          dur="4s"
          repeatCount="indefinite"
          path="M25,5 A20,20 0 1,1 25,45 A20,20 0 1,1 25,5"
        />
      </circle>
      <circle r="2" fill="currentColor">
        <animateMotion
          dur="5s"
          repeatCount="indefinite"
          path="M25,5 A20,20 0 1,1 25,45 A20,20 0 1,1 25,5"
        />
      </circle>
    </svg>
  );
}
