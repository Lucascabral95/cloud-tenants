import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: string;
  action?: ReactNode;
};

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 border-b border-[#d8d6cf] pb-5 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.2em] text-[#f5a623]">Workspace overview</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-[#10283f]">{title}</h1>
        {description ? <p className="mt-3 max-w-2xl text-sm leading-6 text-[#5b6773]">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
