const metrics = [
  { label: "Active tenants", value: "0" },
  { label: "Projects", value: "0" },
  { label: "Plan upgrades", value: "0" },
  { label: "Open saga failures", value: "0" }
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-cloud px-6 py-8 text-ink">
      <section className="mx-auto flex max-w-6xl flex-col gap-8">
        <header className="flex flex-col gap-2 border-b border-slate-200 pb-5">
          <p className="text-sm font-medium uppercase tracking-normal text-teal">CloudTenants</p>
          <h1 className="text-3xl font-semibold">Tenant operations</h1>
          <p className="max-w-2xl text-sm leading-6 text-slate-600">
            Workspace activity, plan health, usage limits, and critical operations in one place.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric) => (
            <article key={metric.label} className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm text-slate-500">{metric.label}</p>
              <p className="mt-2 text-2xl font-semibold">{metric.value}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
