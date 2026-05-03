export type SagaInstanceRow = {
  id: string;
  saga_type: string;
  aggregate_type: string | null;
  aggregate_id: string | null;
  status: string;
  idempotency_key: string;
  correlation_id: string | null;
  context: Record<string, unknown>;
  result_payload: Record<string, unknown> | null;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type SagaStepRow = {
  id: string;
  saga_instance_id: string;
  name: string;
  sequence_no: number;
  status: string;
  attempts: number;
  request_payload: Record<string, unknown> | null;
  response_payload: Record<string, unknown> | null;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type SagaIdempotencyKeyRow = {
  operation: string;
  key: string;
  request_hash: string;
  response_payload: unknown;
  status: string;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
};

export type SagaInstanceRecord = {
  id: string;
  sagaType: string;
  aggregateType: string | null;
  aggregateId: string | null;
  status: string;
  idempotencyKey: string;
  correlationId: string | null;
  context: Record<string, unknown>;
  resultPayload: Record<string, unknown> | null;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type SagaStepRecord = {
  id: string;
  sagaInstanceId: string;
  name: string;
  sequenceNo: number;
  status: string;
  attempts: number;
  requestPayload: Record<string, unknown> | null;
  responsePayload: Record<string, unknown> | null;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type SagaIdempotencyRecord = {
  operation: string;
  key: string;
  requestHash: string;
  responsePayload: unknown;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export function mapSagaInstanceRow(row: SagaInstanceRow): SagaInstanceRecord {
  return {
    id: row.id,
    sagaType: row.saga_type,
    aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id,
    status: row.status,
    idempotencyKey: row.idempotency_key,
    correlationId: row.correlation_id,
    context: row.context,
    resultPayload: row.result_payload,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapSagaStepRow(row: SagaStepRow): SagaStepRecord {
  return {
    id: row.id,
    sagaInstanceId: row.saga_instance_id,
    name: row.name,
    sequenceNo: row.sequence_no,
    status: row.status,
    attempts: row.attempts,
    requestPayload: row.request_payload,
    responsePayload: row.response_payload,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapSagaIdempotencyKeyRow(row: SagaIdempotencyKeyRow): SagaIdempotencyRecord {
  return {
    operation: row.operation,
    key: row.key,
    requestHash: row.request_hash,
    responsePayload: row.response_payload,
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
