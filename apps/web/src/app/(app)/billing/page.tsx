import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PlanUpgradePanel } from "@/features/billing/components/plan-upgrade-panel";

export default function BillingPage() {
  return (
    <>
      <PageHeader
        title="Billing"
        description="Review plan capacity and start plan upgrade workflows."
      />
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-ink">Plan upgrade</h2>
        </CardHeader>
        <CardContent>
          <PlanUpgradePanel />
        </CardContent>
      </Card>
    </>
  );
}
