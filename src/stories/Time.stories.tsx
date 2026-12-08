import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Time' };
export default meta;

export const CalendarHeatmap: StoryObj = chartStory('calendar-heatmap');
export const Timeline: StoryObj = chartStory('timeline');
export const Candlestick: StoryObj = chartStory('candlestick');
