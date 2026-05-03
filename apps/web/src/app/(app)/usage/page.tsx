import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { UsageSummaryPanel } from "@/features/usage/components/usage-summary";

export default function UsagePage() {
  return (
    <>
      <PageHeader title="Usage" description="Current tenant usage and plan limits." />
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-ink">Current period</h2>
        </CardHeader>
        <CardContent>
          <UsageSummaryPanel />
        </CardContent>
      </Card>
    </>
  );
}
