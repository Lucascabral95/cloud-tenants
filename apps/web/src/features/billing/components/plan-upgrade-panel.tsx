"use client";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSessionStore } from "@/shared/store/session.store";
import { useUpgradePlan } from "../hooks/use-upgrade-plan";

export function PlanUpgradePanel() {
  const session = useSessionStore((state) => state.session);
  const { error, isSubmitting, isSuccess, upgradeTo } = useUpgradePlan();

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {isSuccess ? <Alert tone="success">Plan upgrade saga accepted.</Alert> : null}

      <div className="rounded-lg border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Current workspace</p>
            <p className="mt-1 font-medium text-ink">{session?.tenant.name ?? "Workspace"}</p>
          </div>
          <Badge tone="teal">FREE</Badge>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="font-medium text-ink">PRO</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">50 projects, 25 users, 100k requests per month.</p>
          <Button className="mt-4 w-full" isLoading={isSubmitting} onClick={() => upgradeTo("PRO")}>
            Upgrade to PRO
          </Button>
        </div>
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="font-medium text-ink">ENTERPRISE</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">Configurable limits for larger workspaces.</p>
          <Button className="mt-4 w-full" variant="secondary" isLoading={isSubmitting} onClick={() => upgradeTo("ENTERPRISE")}>
            Request enterprise
          </Button>
        </div>
      </div>
    </div>
  );
}
