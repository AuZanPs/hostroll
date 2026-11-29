import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppLayout, PublicLayout } from './components/Chrome';
import { AuthScreen } from './screens/Auth';
import { Billing } from './screens/Billing';
import { Dashboard } from './screens/Dashboard';
import { Hosts } from './screens/Hosts';
import { Landing } from './screens/Landing';
import { Legal, NotFound } from './screens/Legal';
import { Payroll } from './screens/Payroll';
import { Payslip } from './screens/Payslip';
import { Schedule } from './screens/Schedule';
import { ApiError } from './lib/api';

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
      { path: '/masuk', element: <AuthScreen mode="masuk" /> },
      { path: '/daftar', element: <AuthScreen mode="daftar" /> },
      { path: '/syarat', element: <Legal page="syarat" /> },
      { path: '/privasi', element: <Legal page="privasi" /> },
      { path: '/refund', element: <Legal page="refund" /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/slip/:token', element: <Payslip /> },
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'jadwal', element: <Schedule /> },
      { path: 'host', element: <Hosts /> },
      { path: 'gaji', element: <Payroll /> },
      { path: 'langganan', element: <Billing /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
