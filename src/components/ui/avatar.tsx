import { initials } from "@/lib/format";
import { cn } from "./cn";

export function Avatar({
  name,
  email,
  image,
  size = 36,
  className,
}: {
  name: string | null;
  email: string;
  image?: string | null;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size, fontSize: size * 0.38 };
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" referrerPolicy="no-referrer" style={style} className={cn("shrink-0 rounded-full object-cover", className)} />;
  }
  return (
    <span
      aria-hidden
      style={style}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-pen-wash font-semibold text-pen-dark", className)}
    >
      {initials(name, email)}
    </span>
  );
}
