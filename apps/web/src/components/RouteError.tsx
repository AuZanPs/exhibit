import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { button } from './button-variants';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/** A route that throws while rendering or loading lands here, inside the normal shell. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (!notFound) console.error(error);
  return (
    <div className="shell">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="page-col">
        <div className="state py-24">
          <p className="label-mono">{notFound ? 'Error 404' : 'Error'}</p>
          <h1 className="page-title">{notFound ? 'Page not found' : 'Something went wrong'}</h1>
          <p className="state__body">
            {notFound
              ? 'This link may be mistyped, or the page has moved.'
              : 'This page stopped partway. Reload it, or head back to the start.'}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <button type="button" className={button({ variant: 'outline' })} onClick={() => window.location.reload()}>
              Reload
            </button>
            <Link to="/" className={button({ variant: 'primary' })}>
              Go home
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
