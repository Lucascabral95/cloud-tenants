export type EventEnvelope<TPayload> = {
  eventId: string;
  eventType: string;
  schemaVersion: number;
  tenantId: string;
  correlationId: string;
  occurredAt: string;
  producer: "billing-service";
  payload: TPayload;
};

export type PlanChangedPayload = {
  oldPlan: "FREE" | "PRO" | "ENTERPRISE";
  newPlan: "FREE" | "PRO" | "ENTERPRISE";
  changedBy: string;
};
