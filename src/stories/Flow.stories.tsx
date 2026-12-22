import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Flow' };
export default meta;

export const Sankey: StoryObj = chartStory('sankey');
export const ChordDiagram: StoryObj = chartStory('chord-diagram');
export const ForceGraph: StoryObj = chartStory('force-graph');
export const TreeDiagram: StoryObj = chartStory('tree-diagram');
export const ArcDiagram: StoryObj = chartStory('arc-diagram');
