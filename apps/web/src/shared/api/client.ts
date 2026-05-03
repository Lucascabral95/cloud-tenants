export type ApiError = {
  code: string;
  message: string;
  correlation_id: string;
};

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly correlationId?: string;

  constructor(status: number, error: ApiError) {
    super(error.message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = error.code;
    this.correlationId = error.correlation_id;
  }
}

export async function apiFetch<TResponse>(path: string, init?: RequestInit): Promise<TResponse> {
  const isInternalPath = path.startsWith("/api/");
  const baseUrl = isInternalPath ? "" : process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8080/api/v1";
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers
    }
  });

  if (!response.ok) {
    const error = await readApiError(response);
    throw new ApiRequestError(response.status, error);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return response.json() as Promise<TResponse>;
}

async function readApiError(response: Response): Promise<ApiError> {
  try {
    return (await response.json()) as ApiError;
  } catch {
    return {
      code: "REQUEST_FAILED",
      message: "The request could not be completed.",
      correlation_id: response.headers.get("x-correlation-id") ?? "unavailable"
    };
  }
}
