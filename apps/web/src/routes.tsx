import { Outlet, ScrollRestoration, createBrowserRouter } from 'react-router';
import { AppIndex, AppLayout } from './components/AppLayout';
import { PublicLayout } from './components/PublicLayout';
import { RouteError } from './components/RouteError';
import { LoadingState } from './components/States';

function Root() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

function Fallback() {
  return <LoadingState />;
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    HydrateFallback: Fallback,
    children: [
      {
        element: <PublicLayout />,
        errorElement: <RouteError />,
        children: [
          { path: '/', lazy: () => import('./screens/Home').then((m) => ({ Component: m.Home })) },
          { path: '/pricing', lazy: () => import('./screens/Pricing').then((m) => ({ Component: m.Pricing })) },
          { path: '/quality', lazy: () => import('./screens/Quality').then((m) => ({ Component: m.Quality })) },
          { path: '/terms', lazy: () => import('./screens/Legal').then((m) => ({ Component: m.Terms })) },
          { path: '/privacy', lazy: () => import('./screens/Legal').then((m) => ({ Component: m.Privacy })) },
          { path: '/security', lazy: () => import('./screens/Legal').then((m) => ({ Component: m.Security })) },
          { path: '/dpa', lazy: () => import('./screens/Legal').then((m) => ({ Component: m.Dpa })) },
          { path: '/signin', lazy: () => import('./screens/Auth').then((m) => ({ Component: m.SignIn })) },
          { path: '/signup', lazy: () => import('./screens/Auth').then((m) => ({ Component: m.SignUp })) },
          {
            path: '/onboarding',
            lazy: () => import('./screens/Onboarding').then((m) => ({ Component: m.Onboarding })),
          },
          { path: '*', lazy: () => import('./screens/NotFound').then((m) => ({ Component: m.NotFound })) },
        ],
      },
      { path: '/app', element: <AppIndex /> },
      {
        path: '/w/:wid',
        element: <AppLayout />,
        errorElement: <RouteError />,
        children: [
          {
            index: true,
            lazy: () => import('./screens/app/Overview').then((m) => ({ Component: m.Overview })),
          },
          {
            path: 'evidence',
            lazy: () => import('./screens/app/Evidence').then((m) => ({ Component: m.Evidence })),
          },
          {
            path: 'evidence/:docId',
            lazy: () => import('./screens/app/EvidenceDetail').then((m) => ({ Component: m.EvidenceDetail })),
          },
          {
            path: 'search',
            lazy: () => import('./screens/app/Search').then((m) => ({ Component: m.Search })),
          },
          {
            path: 'questionnaires',
            lazy: () => import('./screens/app/Questionnaires').then((m) => ({ Component: m.Questionnaires })),
          },
          {
            path: 'questionnaires/new',
            lazy: () => import('./screens/app/ImportWizard').then((m) => ({ Component: m.ImportWizard })),
          },
          {
            path: 'questionnaires/:qid',
            lazy: () => import('./screens/app/review/Review').then((m) => ({ Component: m.Review })),
          },
          {
            path: 'answers',
            lazy: () => import('./screens/app/Answers').then((m) => ({ Component: m.Answers })),
          },
          {
            path: 'settings',
            lazy: () => import('./screens/app/Settings').then((m) => ({ Component: m.Settings })),
          },
          {
            path: '*',
            lazy: () => import('./screens/NotFound').then((m) => ({ Component: m.AppNotFound })),
          },
        ],
      },
    ],
  },
]);
