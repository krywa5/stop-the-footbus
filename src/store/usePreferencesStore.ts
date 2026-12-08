import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PreferencesState {
  soundMuted: boolean;
  guestNick: string;
  language: 'pl' | 'en';
  toggleSoundMuted: () => void;
  setGuestNick: (nick: string) => void;
  setLanguage: (lang: 'pl' | 'en') => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      soundMuted: false,
      guestNick: '',
      language: 'pl',
      toggleSoundMuted: () => set((s) => ({ soundMuted: !s.soundMuted })),
      setGuestNick: (nick: string) => set({ guestNick: nick }),
      setLanguage: (language: 'pl' | 'en') => set({ language }),
    }),
    {
      name: 'footbus_preferences_v1',
    },
  ),
);
