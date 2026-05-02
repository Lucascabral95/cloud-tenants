export enum SagaStatus {
  Pending = "PENDING",
  Running = "RUNNING",
  Completed = "COMPLETED",
  Failed = "FAILED",
  Compensating = "COMPENSATING",
  Compensated = "COMPENSATED",
  CompensationFailed = "COMPENSATION_FAILED"
}
