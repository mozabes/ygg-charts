import type { Meta, StoryObj } from '@storybook/react-vite';
import { chartStory } from './helpers';

const meta: Meta = { title: 'Charts/Relationship' };
export default meta;

export const ScatterChart: StoryObj = chartStory('scatter-chart');
export const Hexbin: StoryObj = chartStory('hexbin');
export const ContourPlot: StoryObj = chartStory('contour-plot');
export const ParallelCoordinates: StoryObj = chartStory('parallel-coordinates');
export const MatrixHeatmap: StoryObj = chartStory('matrix-heatmap');
export const RadarChart: StoryObj = chartStory('radar-chart');
export const ScatterMatrix: StoryObj = chartStory('scatter-matrix');
export const TernaryPlot: StoryObj = chartStory('ternary-plot');
export const VectorField: StoryObj = chartStory('vector-field');
export const UpSetPlot: StoryObj = chartStory('up-set-plot');
