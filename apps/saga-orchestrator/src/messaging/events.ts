export type TenantOnboardingCompletedPayload = {
  sagaId: string;
  ownerUserId: string;
  subscriptionId: string;
  planCode: "FREE" | "PRO" | "ENTERPRISE";
};
