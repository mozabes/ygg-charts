import type { Preview } from '@storybook/react-vite';
import React from 'react';
import '../src/charts.css';
import '../src/themes/atlas.css';

const SURFACES: Record<string, { className?: string; background: string; color: string }> = {
  light: { background: '#ffffff', color: '#191919' },
  dark: { background: '#191919', color: '#efefef' },
  atlas: { className: 'yggc-theme-atlas', background: '#f4ecda', color: '#241d14' },
  'atlas-dark': { className: 'yggc-theme-atlas yggc-theme-atlas-dark', background: '#1f1a14', color: '#efe6d0' },
};

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Chart theme',
      toolbar: { title: 'Theme', icon: 'paintbrush', items: Object.keys(SURFACES), dynamicTitle: true },
    },
    renderer: {
      description: 'Renderer',
      toolbar: { title: 'Renderer', icon: 'lightning', items: ['auto', 'webgpu', 'canvas'], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'light', renderer: 'auto' },
  decorators: [
    (Story, context) => {
      const surface = SURFACES[context.globals['theme'] as string] ?? SURFACES.light;
      return (
        <div className={surface.className} style={{ background: surface.background, color: surface.color, padding: 24, fontFamily: 'system-ui, sans-serif' }}>
          <Story />
        </div>
      );
    },
  ],
  parameters: { layout: 'fullscreen', a11y: { test: 'todo' } },
};
export default preview;
