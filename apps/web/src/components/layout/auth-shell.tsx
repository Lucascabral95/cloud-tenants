import type { ReactNode } from "react";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <main className="grid min-h-screen bg-cloud text-ink lg:grid-cols-[1fr_520px]">
      <section className="hidden border-r border-slate-200 bg-white px-10 py-12 lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-sm font-semibold text-teal">CloudTenants</p>
          <h1 className="mt-8 max-w-xl text-4xl font-semibold leading-tight text-ink">
            Tenant operations for product teams that need control.
          </h1>
        </div>
        <div className="grid max-w-xl grid-cols-3 gap-3">
          {["RBAC", "Billing", "Usage"].map((item) => (
            <div key={item} className="rounded-lg border border-slate-200 p-4">
              <p className="text-sm font-medium text-slate-700">{item}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <div className="mb-7">
            <p className="text-sm font-semibold text-teal lg:hidden">CloudTenants</p>
            <h2 className="mt-2 text-2xl font-semibold text-ink">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{subtitle}</p>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
