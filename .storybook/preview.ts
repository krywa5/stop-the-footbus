import type { Preview } from '@storybook/react';
import '../src/i18n';
import '../src/index.css';

const preview: Preview = {
  parameters: {
    backgrounds: {
      default: 'footbus-dark',
      values: [
        { name: 'footbus-dark', value: '#090d16' },
        { name: 'pitch-green', value: '#022c22' },
      ],
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;
