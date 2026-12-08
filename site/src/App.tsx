import { Button, Container, EmptyState, Link, Navbar, SiteFooter, ThemeToggle } from '@mozabes/ygg-ui';
import { useEffect } from 'react';
import { samples } from '../../src/catalog/samples';
import { ChartPage } from './pages/ChartPage';
import { Charts } from './pages/Charts';
import { Guide } from './pages/Guide';
import { Home } from './pages/Home';
import { Theming } from './pages/Theming';
import { BASE, Router } from './router';

const PAGES: Record<string, { title: string; page: () => React.JSX.Element }> = {
  '/': { title: 'Charts for React, drawn with WebGPU', page: Home },
  '/charts': { title: 'The charts', page: Charts },
  '/theming': { title: 'Theming', page: Theming },
  '/guide': { title: 'Guide', page: Guide },
};

function resolve(path: string) {
  const sample = samples.find((s) => path === `/charts/${s.id}`);
  if (sample) return { title: sample.name, page: () => <ChartPage key={sample.id} sample={sample} /> };
  return (
    PAGES[path] ?? {
      title: 'Page not found',
      page: () => (
        <Container size="small">
          <EmptyState title="No such plate" description="The address may be mistyped or the page may have moved.">
            <Button href="/">Go to the home page</Button>
          </EmptyState>
        </Container>
      ),
    }
  );
}

function Page({ path }: { path: string }) {
  const route = resolve(path);
  const Current = route.page;
  useEffect(() => {
    document.title = `ygg-charts: ${route.title}`;
  }, [route.title]);
  const link = (href: string, label: string) => (
    <Link href={href} variant="muted" aria-current={path === href || (href !== '/' && path.startsWith(href)) ? 'page' : undefined}>{label}</Link>
  );
  return (
    <>
      <Navbar
        wrapLinks
        contained
        plainLinks
        linksAlign="end"
        brand={<Link href="/" variant="muted" className="brand"><img className="mark" src={`${BASE}/favicon.svg`} alt="" />ygg-charts</Link>}
        actions={<ThemeToggle target="html" defaultTheme="light" />}
      >
        {link('/charts', 'Charts')}
        {link('/theming', 'Theming')}
        {link('/guide', 'Guide')}
        <Link href="/storybook/index.html" variant="muted">Storybook</Link>
      </Navbar>
      <Current />
      <SiteFooter
        contained
        brand="ygg-charts"
        columns={[
          { title: 'Atlas', links: [{ label: 'Charts', href: '/charts' }, { label: 'Theming', href: '/theming' }, { label: 'Guide', href: '/guide' }] },
          { title: 'Elsewhere', links: [{ label: 'Storybook', href: '/storybook/index.html' }, { label: 'llms.txt', href: '/llms.txt' }] },
        ]}
      >
        All figures shown on this site are invented.
      </SiteFooter>
    </>
  );
}

export function App() {
  return <Router>{(path) => <Page path={path} />}</Router>;
}
