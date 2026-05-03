import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AuditLogTable } from "@/features/audit/components/audit-log-table";

export default function AuditPage() {
  return (
    <>
      <PageHeader title="Audit logs" description="Critical actions for the active tenant." />
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-ink">Recent events</h2>
        </CardHeader>
        <CardContent>
          <AuditLogTable />
        </CardContent>
      </Card>
    </>
  );
}
