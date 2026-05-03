import { create } from "zustand";
import type { Session } from "@/features/auth/types";

type SessionStatus = "idle" | "loading" | "authenticated" | "anonymous";

type SessionState = {
  session: Session | null;
  status: SessionStatus;
  setLoading: () => void;
  setSession: (session: Session) => void;
  clearSession: () => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  status: "idle",
  setLoading: () => set({ status: "loading" }),
  setSession: (session) => set({ session, status: "authenticated" }),
  clearSession: () => set({ session: null, status: "anonymous" })
}));
