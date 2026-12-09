import { clsx, type ClassValue } from 'clsx';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { twMerge } from 'tailwind-merge';
import type { UserProfile } from '@/types/game';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Maps react-hook-form's `register(...)` `{ ref, ...rest }` onto `{ inputRef: ref, ...rest }`
 * so `React.FC` Input components in React 18 receive the DOM `<input>` ref cleanly.
 */
export function registerInput<TFieldName extends string>(
  registration: UseFormRegisterReturn<TFieldName>,
): Omit<UseFormRegisterReturn<TFieldName>, 'ref'> & {
  inputRef: UseFormRegisterReturn<TFieldName>['ref'];
} {
  const { ref, ...rest } = registration;
  return {
    ...rest,
    inputRef: ref,
  };
}

/**
 * Resolves the display name of an authenticated user according to game rules:
 * If nick is provided -> nick; otherwise -> firstName.
 */
export function resolveProfileDisplayName(profile: Pick<UserProfile, 'nick' | 'firstName'>): string {
  const cleanNick = profile.nick?.trim();
  if (cleanNick && cleanNick.length > 0) {
    return cleanNick;
  }
  return profile.firstName?.trim() || 'Gracz';
}

export function generateRoomCode(): string {
  // Unambiguous uppercase alphanumeric characters (no 0/O, 1/I)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function formatDateTime(isoString: string, locale = 'pl-PL'): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export interface PresetAvatar {
  id: string;
  label: string;
  svgDataUrl: string;
}

function makeAvatarSvg(bg1: string, bg2: string, emoji: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="96" y2="96" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/><text x="48" y="62" font-size="42" text-anchor="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'ball', label: 'Piłka', svgDataUrl: makeAvatarSvg('#059669', '#022c22', '⚽') },
  { id: 'trophy', label: 'Puchar', svgDataUrl: makeAvatarSvg('#d97706', '#78350f', '🏆') },
  { id: 'gloves', label: 'Bramkarz', svgDataUrl: makeAvatarSvg('#0284c7', '#0c4a6e', '🧤') },
  { id: 'boot', label: 'Snajper', svgDataUrl: makeAvatarSvg('#dc2626', '#7f1d1d', '👟') },
  { id: 'whistle', label: 'Sędzia', svgDataUrl: makeAvatarSvg('#4f46e5', '#1e1b4b', '🟨') },
  { id: 'bus', label: 'Footbus', svgDataUrl: makeAvatarSvg('#10b981', '#064e3b', '🚌') },
];

/**
 * Compresses an uploaded image file in-browser using HTMLCanvasElement to a lightweight WebP (<= ~40 KB)
 * so avatar storage stays well within free tier quotas.
 */
export async function compressImageToWebp(file: File, maxSizePx = 192): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = maxSizePx;
  canvas.height = maxSizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Center-crop square
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, maxSizePx, maxSizePx);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Image compression failed'));
      },
      'image/webp',
      0.78,
    );
  });
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}
