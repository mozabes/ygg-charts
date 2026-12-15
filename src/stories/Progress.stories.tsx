import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Progress' };
export default meta;

export const Gauge: StoryObj = chartStory('gauge');
export const ProgressRings: StoryObj = chartStory('progress-rings');
export const BulletChart: StoryObj = chartStory('bullet-chart');
export const FunnelChart: StoryObj = chartStory('funnel-chart');
