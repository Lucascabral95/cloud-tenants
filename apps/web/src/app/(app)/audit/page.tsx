import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AuditConsole } from "@/features/audit/components/audit-console";

export default function AuditPage() {
  return (
    <>
      <PageHeader title="Audit trail" description="Critical tenant events, identities and operational traces." />
      <Suspense fallback={null}>
        <AuditConsole />
      </Suspense>
    </>
  );
}
