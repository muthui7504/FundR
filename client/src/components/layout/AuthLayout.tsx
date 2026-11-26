import type { ReactNode } from "react";
import { Logo } from "./Logo";

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-36 -top-40 size-[26rem] rounded-full bg-primary/10 blur-3xl lg:hidden"
      />
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(400px,0.95fr)]">
        <section className="relative flex min-h-screen flex-col px-5 py-6 sm:px-9 sm:py-8 lg:px-14 xl:px-20">
          <Logo />
          <main className="mx-auto my-auto w-full max-w-[430px] py-10">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/10 bg-primary-soft/70 px-3 py-1.5 text-[0.68rem] font-bold tracking-[0.13em] text-primary">
              <span className="size-1.5 rounded-full bg-primary" />
              FUNDRAISING, TOGETHER
            </div>
            <h1 className="font-display text-[2.55rem] font-semibold leading-[1.06] tracking-[-0.045em] text-foreground sm:text-5xl">
              {title}
            </h1>
            <p className="mt-3 max-w-sm text-[0.95rem] leading-7 text-muted-foreground sm:text-base">
              {subtitle}
            </p>
            <div className="mt-7 sm:mt-8">{children}</div>
          </main>
          <p className="hidden pb-1 text-xs text-muted-foreground/80 sm:block lg:hidden">
            FundR · Bringing people together for what matters
          </p>
        </section>

        <aside className="relative hidden min-h-screen overflow-hidden bg-ink text-ink-foreground lg:flex lg:flex-col lg:justify-between lg:px-10 lg:py-12 xl:px-16 xl:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-36 size-[34rem] rounded-full border border-white/[0.08]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-16 size-[25rem] rounded-full border border-white/[0.08]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 top-2 size-[16rem] rounded-full border border-white/[0.08]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-24 left-10 size-56 rounded-full bg-primary/20 blur-[90px]"
          />

          <div className="relative flex items-center gap-3 text-sm font-medium text-white/75">
            <span className="grid size-10 place-items-center rounded-[0.9rem] bg-white/10 ring-1 ring-white/10">
              <img src="/fundr-icon.svg" alt="" aria-hidden="true" className="size-7 rounded-lg" />
            </span>
            <span>Good things grow when we give together.</span>
          </div>

          <div className="relative my-auto max-w-xl py-20 xl:py-28">
            <p className="mb-6 text-xs font-bold tracking-[0.18em] text-emerald-200/80">
              MADE FOR COMMUNITY
            </p>
            <blockquote className="font-display text-4xl font-medium leading-[1.16] tracking-[-0.035em] xl:text-[3.4rem]">
              “We raised more for our sanctuary in three months than in the previous two years.”
            </blockquote>
            <div className="mt-8 flex items-center gap-3">
              <span className="h-px w-8 bg-amber-300/80" />
              <p className="text-sm text-white/65">Peter Otieno · Grace Church, Nairobi</p>
            </div>
          </div>

          <p className="relative text-xs tracking-wide text-white/40">
            Every contribution brings a community closer.
          </p>
        </aside>
      </div>
    </div>
  );
}
