import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/stories/**/*.stories.tsx'],
  addons: ['@storybook/addon-vitest', '@storybook/addon-a11y', '@storybook/addon-docs'],
  framework: '@storybook/react-vite',
  // Storybook picks these up as its own tab icon.
  staticDirs: [{ from: '../site/public/favicon.svg', to: '/favicon.svg' }],
};
export default config;
