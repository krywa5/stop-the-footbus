import { create } from 'zustand';
import type { LatinLetter } from '@/types/game';

interface ActiveRoundHudState {
  isActive: boolean;
  letter: LatinLetter | null;
  remainingSeconds: number;
  isUrgent: boolean;
  setRoundHud: (payload: {
    letter: LatinLetter;
    remainingSeconds: number;
    isUrgent: boolean;
  }) => void;
  clearRoundHud: () => void;
}

export const useActiveRoundHudStore = create<ActiveRoundHudState>((set) => ({
  isActive: false,
  letter: null,
  remainingSeconds: 0,
  isUrgent: false,
  setRoundHud: ({ letter, remainingSeconds, isUrgent }) =>
    set({
      isActive: true,
      letter,
      remainingSeconds,
      isUrgent,
    }),
  clearRoundHud: () =>
    set({
      isActive: false,
      letter: null,
      remainingSeconds: 0,
      isUrgent: false,
    }),
}));
