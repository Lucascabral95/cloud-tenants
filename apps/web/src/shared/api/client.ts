export type ApiError = {
  code: string;
  message: string;
  correlation_id: string;
};

export async function apiFetch<TResponse>(path: string, init?: RequestInit): Promise<TResponse> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8080/api/v1"}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers
    }
  });

  if (!response.ok) {
    const error = (await response.json()) as ApiError;
    throw new Error(`${error.code}: ${error.message}`);
  }

  return response.json() as Promise<TResponse>;
}
