import { Card, CardContent } from "@/components/ui/card";

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
};

export function MetricCard({ label, value, detail }: MetricCardProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-2 text-2xl font-semibold text-ink">{value}</p>
        {detail ? <p className="mt-1 text-xs text-slate-500">{detail}</p> : null}
      </CardContent>
    </Card>
  );
}
