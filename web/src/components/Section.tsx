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
    <section id={id} aria-labelledby={`${id}-title`} data-tint={tint}>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <div className="max-w-2xl">
            <h2 id={`${id}-title`} className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {title}
            </h2>
            <p className="mt-3 leading-relaxed text-muted">{lead}</p>
          </div>
          {aside}
        </div>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}
