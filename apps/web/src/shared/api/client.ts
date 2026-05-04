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

let refreshRequest: Promise<boolean> | null = null;

export async function apiFetch<TResponse>(path: string, init?: RequestInit): Promise<TResponse> {
  const isInternalPath = path.startsWith("/api/");
  const baseUrl = isInternalPath ? "" : process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8080/api/v1";
  const executeRequest = () =>
    fetch(`${baseUrl}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...init?.headers
      }
    });

  let response = await executeRequest();

  if (!response.ok) {
    const error = await readApiError(response);
    if (shouldRefreshSession(path, response.status)) {
      const refreshed = await refreshSession();
      if (refreshed) {
        response = await executeRequest();
        if (response.ok) {
          return readResponse<TResponse>(response);
        }

        throw new ApiRequestError(response.status, await readApiError(response));
      }
    }

    throw new ApiRequestError(response.status, error);
  }

  return readResponse<TResponse>(response);
}

async function readResponse<TResponse>(response: Response): Promise<TResponse> {
  if (response.status === 204) {
    return undefined as TResponse;
  }

  return response.json() as Promise<TResponse>;
}

function shouldRefreshSession(path: string, status: number) {
  if (status !== 401 || typeof window === "undefined") {
    return false;
  }

  if (!path.startsWith("/api/")) {
    return false;
  }

  return !path.startsWith("/api/auth/");
}

async function refreshSession(): Promise<boolean> {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      try {
        const response = await fetch("/api/auth/refresh", {
          method: "POST",
          credentials: "include",
          cache: "no-store"
        });
        return response.ok;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshRequest = null;
    });
  }

  return refreshRequest;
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
