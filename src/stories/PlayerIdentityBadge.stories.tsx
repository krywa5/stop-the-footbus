import type { Meta, StoryObj } from '@storybook/react';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { PRESET_AVATARS } from '@/lib/utils';

const meta: Meta<typeof PlayerIdentityBadge> = {
  title: 'Game/PlayerIdentityBadge',
  component: PlayerIdentityBadge,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof PlayerIdentityBadge>;

export const MasterHostPlayer: Story = {
  args: {
    displayName: 'ElCapitano9',
    avatarUrl: PRESET_AVATARS[1].svgDataUrl,
    rankPoints: 115,
    isHost: true,
    isCurrentUser: true,
  },
};

export const GuestNoStar: Story = {
  args: {
    displayName: 'KibicLegii',
    rankPoints: 0,
    isHost: false,
    isCurrentUser: false,
  },
};

export const EmeraldPlayer: Story = {
  args: {
    displayName: 'TikiTakaOla',
    avatarUrl: PRESET_AVATARS[0].svgDataUrl,
    rankPoints: 52,
    isHost: false,
    isCurrentUser: false,
  },
};
