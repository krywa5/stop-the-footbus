import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '@/components/ui/button';

const meta: Meta<typeof Button> = {
  title: 'UI/Button',
  component: Button,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {
  args: {
    children: 'Rozpocznij mecz!',
    variant: 'default',
    size: 'lg',
  },
};

export const StopTheFootbus: Story = {
  args: {
    children: 'STOP THE FOOTBUS!',
    variant: 'stopbus',
    size: 'xl',
  },
};
