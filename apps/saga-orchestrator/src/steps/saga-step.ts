export enum SagaStepStatus {
  Pending = "PENDING",
  Running = "RUNNING",
  Completed = "COMPLETED",
  Failed = "FAILED",
  Compensated = "COMPENSATED"
}

export type SagaStep = {
  name: string;
  status: SagaStepStatus;
  attempts: number;
  errorMessage?: string;
};
