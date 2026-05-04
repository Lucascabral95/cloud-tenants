import { Card, CardContent } from "@/components/ui/card";

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
};

export function MetricCard({ label, value, detail }: MetricCardProps) {
  return (
    <Card className="relative">
      <CardContent className="p-5">
        <div className="absolute left-0 top-0 h-full w-1 bg-[#f5a623]" />
        <p className="text-sm font-bold text-[#5b6773]">{label}</p>
        <p className="mt-3 text-3xl font-black tracking-tight text-[#10283f]">{value}</p>
        {detail ? <p className="mt-2 text-xs font-bold uppercase tracking-[0.14em] text-[#6a7480]">{detail}</p> : null}
      </CardContent>
    </Card>
  );
}
