import { LinkProvider, matchHref, type LinkComponentProps } from '@mozabes/ygg-ui';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';

// Just enough history routing; the site takes no dependency the library and ygg-ui don't.
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const NAV = 'site:navigate';

const currentPath = () => window.location.pathname.slice(BASE.length).replace(/\/(index\.html)?$/, '') || '/';
const isAppRoute = (href: string) => href.startsWith('/') && !href.startsWith('/storybook') && !/\.[a-z]+$/.test(href);

function SiteLink({ href, onClick, ...rest }: LinkComponentProps) {
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || !isAppRoute(href)) return;
    e.preventDefault();
    window.history.pushState(null, '', BASE + href);
    window.dispatchEvent(new Event(NAV));
    window.scrollTo(0, 0);
  };
  return <a {...rest} href={href.startsWith('/') ? BASE + href : href} onClick={follow} />;
}

export function Router({ children }: { children: (path: string) => ReactNode }) {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const update = () => setPath(currentPath());
    window.addEventListener('popstate', update);
    window.addEventListener(NAV, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(NAV, update);
    };
  }, []);
  return (
    <LinkProvider component={SiteLink} isActive={(href, end) => matchHref(path, href, end)}>
      {children(path)}
    </LinkProvider>
  );
}
