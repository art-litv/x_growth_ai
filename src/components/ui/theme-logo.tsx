import Image from "next/image";

interface ThemeLogoProps {
  width?: number;
  height?: number;
  className?: string;
}

export function ThemeLogo({
  width = 200,
  height = 50,
  className,
}: ThemeLogoProps) {
  return (
    <>
      <Image
        src="/logo_full.svg"
        alt="Commeta"
        width={width}
        height={height}
        priority
        className={`${className ?? ""} block dark:hidden`}
      />
      <Image
        src="/logo_full_dark.svg"
        alt="Commeta"
        width={width}
        height={height}
        priority
        className={`${className ?? ""} hidden dark:block`}
      />
    </>
  );
}
