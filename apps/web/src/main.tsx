import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppLayout, PublicLayout } from './components/Chrome';
import { ToastProvider } from './components/Toast';
import { AuthScreen } from './screens/Auth';
import { Billing } from './screens/Billing';
import { Dashboard } from './screens/Dashboard';
import { Hosts } from './screens/Hosts';
import { Landing } from './screens/Landing';
import { Legal, NotFound } from './screens/Legal';
import { Payroll } from './screens/Payroll';
import { Payslip } from './screens/Payslip';
import { Schedule } from './screens/Schedule';
import { Settings } from './screens/Settings';
import { ApiError } from './lib/api';
import { currentMode, syncThemeColor } from './lib/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/sign-in', element: <AuthScreen mode="sign-in" /> },
      { path: '/sign-up', element: <AuthScreen mode="sign-up" /> },
      { path: '/terms', element: <Legal page="terms" /> },
      { path: '/privacy', element: <Legal page="privacy" /> },
      { path: '/refunds', element: <Legal page="refunds" /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/slip/:token', element: <Payslip /> },
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'schedule', element: <Schedule /> },
      { path: 'hosts', element: <Hosts /> },
      { path: 'payroll', element: <Payroll /> },
      { path: 'billing', element: <Billing /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound inApp /> },
    ],
  },
]);

syncThemeColor(currentMode());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
