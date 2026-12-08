import { create } from 'zustand';
import { ALL_CATEGORIES, type RoomSettings } from '@/types/game';

interface SingleConfigState {
  settings: RoomSettings;
  setSettings: (settings: RoomSettings) => void;
}

export const useSingleConfigStore = create<SingleConfigState>((set) => ({
  settings: {
    totalRounds: 5,
    roundDurationSeconds: 60,
    stopMode: 'immediate',
    activeCategories: [...ALL_CATEGORIES],
    includeRareLatinLetters: false,
  },
  setSettings: (settings) => set({ settings }),
}));
