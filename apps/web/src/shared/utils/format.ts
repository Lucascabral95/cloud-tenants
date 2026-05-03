export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

export function formatPercent(current: number, limit: number) {
  if (limit <= 0) {
    return 0;
  }

  return Math.min(Math.round((current / limit) * 100), 100);
}
