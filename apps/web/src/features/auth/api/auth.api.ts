import { apiFetch } from "@/shared/api/client";
import type { LoginRequest, OnboardingStatusResponse, RegisterCompanyRequest, RegisterCompanyResponse, Session } from "../types";

export async function login(input: LoginRequest) {
  return apiFetch<Session>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function registerCompany(input: RegisterCompanyRequest) {
  return apiFetch<RegisterCompanyResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function getOnboardingStatus(sagaId: string) {
  return apiFetch<OnboardingStatusResponse>(`/api/auth/register/status/${sagaId}`, {
    method: "GET"
  });
}

export async function logout() {
  return apiFetch<void>("/api/auth/logout", {
    method: "POST"
  });
}

export async function getSession() {
  return apiFetch<Session | null>("/api/auth/session", {
    method: "GET"
  });
}
