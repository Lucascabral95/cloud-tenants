"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/layout/auth-shell";
import { getOnboardingStatus } from "@/features/auth/api/auth.api";

const terminalFailureStatuses = new Set(["FAILED", "COMPENSATED", "COMPENSATION_FAILED"]);

export default function RegisterStatusPage() {
  return (
    <Suspense fallback={<RegisterStatusFallback />}>
      <RegisterStatusContent />
    </Suspense>
  );
}

function RegisterStatusContent() {
  const searchParams = useSearchParams();
  const sagaId = searchParams.get("saga_id") ?? "";
  const query = useQuery({
    queryKey: ["onboarding-status", sagaId],
    queryFn: () => getOnboardingStatus(sagaId),
    enabled: Boolean(sagaId),
    refetchInterval: (queryState) => {
      const status = queryState.state.data?.status;
      return status === "COMPLETED" || (status && terminalFailureStatuses.has(status)) ? false : 1500;
    }
  });

  const status = query.data?.status ?? "PENDING";
  const hasFailed = terminalFailureStatuses.has(status);
  const isCompleted = status === "COMPLETED";

  return (
    <AuthShell title="Preparando tu workspace" subtitle="Estamos creando el tenant, el owner y la sesion inicial de la empresa.">
      <div className="rounded-md border border-[#e1dfdd] bg-white p-4 shadow-[0_1px_2px_rgba(15,15,15,0.04)]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-[#111111]">Estado</p>
          <span className={hasFailed ? "text-sm font-medium text-rose-600" : "text-sm font-medium text-[#2383e2]"}>{status}</span>
        </div>

        <div className="mt-4 space-y-2">
          {(query.data?.steps ?? []).map((step) => (
            <div className="flex items-center justify-between rounded-md bg-[#f7f7f5] px-3 py-2 text-sm" key={step.name}>
              <span className="text-[#37352f]">{step.name}</span>
              <span className="text-[#787774]">{step.status}</span>
            </div>
          ))}
        </div>

        {query.error ? <p className="mt-4 text-sm text-rose-600">No se pudo cargar el estado del onboarding.</p> : null}
        {hasFailed ? <p className="mt-4 text-sm text-rose-600">El onboarding fallo. Proba registrar el workspace nuevamente.</p> : null}

        {isCompleted ? (
          <Link
            className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-md bg-[#2383e2] px-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(15,15,15,0.08)] hover:bg-[#1f76cc]"
            href="/auth/login"
          >
            Ir a login
          </Link>
        ) : (
          <button
            className="mt-5 inline-flex h-10 w-full cursor-not-allowed items-center justify-center rounded-md bg-[#2383e2] px-4 text-sm font-medium text-white opacity-60"
            disabled
            type="button"
          >
            Esperando finalizacion
          </button>
        )}
      </div>
    </AuthShell>
  );
}

function RegisterStatusFallback() {
  return (
    <AuthShell title="Preparando tu workspace" subtitle="Estamos creando el tenant, el owner y la sesion inicial de la empresa.">
      <div className="rounded-md border border-[#e1dfdd] bg-white p-4 shadow-[0_1px_2px_rgba(15,15,15,0.04)]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-[#111111]">Estado</p>
          <span className="text-sm font-medium text-[#2383e2]">PENDING</span>
        </div>
        <p className="mt-4 text-sm text-[#787774]">Cargando estado del onboarding...</p>
      </div>
    </AuthShell>
  );
}
