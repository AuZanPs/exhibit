import { Link } from 'react-router';
import { button } from '@/components/button-variants';
import { EmptyState } from '@/components/States';
import { usePageTitle } from '@/lib/hooks';

export function NotFound() {
  usePageTitle('Page not found');
  return (
    <div className="page-col py-24">
      <EmptyState eyebrow="Error 404" title="Page not found" body="This link may be mistyped, or the page has moved.">
        <Link to="/" className={button({ variant: 'primary' })}>
          Go home
        </Link>
      </EmptyState>
    </div>
  );
}

export function AppNotFound() {
  usePageTitle('Page not found');
  return (
    <div className="py-24">
      <EmptyState eyebrow="Error 404" title="Page not found" body="This part of the workspace does not exist.">
        <Link to="/app" className={button({ variant: 'primary' })}>
          Back to overview
        </Link>
      </EmptyState>
    </div>
  );
}
