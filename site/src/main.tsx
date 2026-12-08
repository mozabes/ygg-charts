import '@mozabes/ygg-ui/styles';
import '../../src/charts.css';
import '../../src/themes/atlas.css';
import './site.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

// The night edition of the charts follows the page's light or dark mode.
const root = document.documentElement;
const dark = window.matchMedia('(prefers-color-scheme: dark)');
const sync = () => {
  const on = root.classList.contains('ygg-theme-dark') || (dark.matches && !root.classList.contains('ygg-theme-light'));
  if (root.classList.contains('yggc-theme-atlas-dark') !== on) root.classList.toggle('yggc-theme-atlas-dark', on);
};
new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
dark.addEventListener('change', sync);
sync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
