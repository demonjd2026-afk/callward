import type { ReactNode } from 'react';

/** One page section: a heading, a short lead, then the content. `tint` sets it on a raised band. */
export function Section({
  id,
  title,
  lead,
  aside,
  tint = false,
  children,
}: {
  id: string;
  title: string;
  lead: ReactNode;
  aside?: ReactNode;
  tint?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={tint ? 'border-y border-seam bg-panel/60' : ''}>
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <div className="max-w-2xl">
            <h2 id={`${id}-title`} className="font-display text-3xl font-bold tracking-tight sm:text-[2.6rem] sm:leading-[1.05]">
              {title}
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">{lead}</p>
          </div>
          {aside}
        </div>
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}
