import { create } from "zustand";

type UiState = {
  isDesktopSidebarCollapsed: boolean;
  isMobileSidebarOpen: boolean;
  toggleDesktopSidebar: () => void;
  openMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  toggleMobileSidebar: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  isDesktopSidebarCollapsed: false,
  isMobileSidebarOpen: false,
  toggleDesktopSidebar: () =>
    set((state) => ({
      isDesktopSidebarCollapsed: !state.isDesktopSidebarCollapsed
    })),
  openMobileSidebar: () => set({ isMobileSidebarOpen: true }),
  closeMobileSidebar: () => set({ isMobileSidebarOpen: false }),
  toggleMobileSidebar: () =>
    set((state) => ({
      isMobileSidebarOpen: !state.isMobileSidebarOpen
    }))
}));
