import type React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { RankStar } from '@/components/game/RankStar';

const AllRankTiersShowcase: React.FC = () => {
  const samplePoints = [0, 5, 10, 15, 20, 30, 45, 65, 105];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 p-4 bg-background text-foreground rounded-2xl border border-border">
      {samplePoints.map((pts) => (
        <div
          key={pts}
          className="flex items-center justify-between rounded-xl border border-border bg-card p-3"
        >
          <RankStar points={pts} size="md" showLabel />
          <span className="font-mono text-xs text-muted-foreground">
            {pts} pkt
          </span>
        </div>
      ))}
    </div>
  );
};

const meta: Meta<typeof RankStar> = {
  title: 'Game/RankStar',
  component: RankStar,
  tags: ['autodocs'],
  argTypes: {
    points: { control: { type: 'number', min: 0, max: 150, step: 1 } },
    size: { control: 'radio', options: ['sm', 'md', 'lg'] },
    showLabel: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof RankStar>;

export const MasterStar: Story = {
  args: {
    points: 105,
    size: 'lg',
    showLabel: true,
  },
};

export const GoldStar: Story = {
  args: {
    points: 24,
    size: 'md',
    showLabel: true,
  },
};

export const AllTiersGallery: Story = {
  render: () => <AllRankTiersShowcase />,
};
