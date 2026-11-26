import { Link } from "@tanstack/react-router";

export function Logo({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="group flex w-fit items-center gap-2.5 font-bold text-foreground">
      <img
        src="/fundr-icon.svg"
        alt=""
        aria-hidden="true"
        className="size-10 rounded-[0.9rem] shadow-[0_5px_14px_-7px_oklch(0.35_0.09_165_/_0.7)] transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105 motion-reduce:transform-none"
      />
      <span className="text-[1.35rem] tracking-[-0.06em]">
        Fund<span className="text-primary">R</span>
      </span>
    </Link>
  );
}
