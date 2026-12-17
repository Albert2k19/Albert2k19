/** Status sesi sederhana yang dipersist (kode undangan tertunda, onboarding dilewati). */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { zustandStorage } from "./storage";

interface SessionState {
  pendingReferral: string | null;
  setPendingReferral: (code: string | null) => void;
  avatarSkipped: boolean;
  setAvatarSkipped: (v: boolean) => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      pendingReferral: null,
      setPendingReferral: (code) => set({ pendingReferral: code }),
      avatarSkipped: false,
      setAvatarSkipped: (v) => set({ avatarSkipped: v }),
    }),
    { name: "moodis-session", storage: createJSONStorage(() => zustandStorage) },
  ),
);
