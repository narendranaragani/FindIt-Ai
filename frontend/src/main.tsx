import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { firebaseConfigured } from './lib/firebase';
import { router } from './routes/router';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 20_000, refetchOnWindowFocus: false } },
});

function ConfigMissing() {
  return (
    <div className="grid min-h-screen place-items-center bg-ink-50 p-6">
      <div className="max-w-lg rounded-xl border border-amber-200 bg-surface p-6 shadow-card">
        <h1 className="text-lg font-semibold text-ink-900">Firebase is not configured</h1>
        <p className="mt-2 text-sm text-ink-600">
          Copy <code className="rounded bg-ink-100 px-1">frontend/.env.example</code> to{' '}
          <code className="rounded bg-ink-100 px-1">frontend/.env</code> and fill in the Firebase Web App settings
          (API key, auth domain, project id, app id), then restart the dev server. The public pages still work.
        </p>
        <a href="/" className="mt-4 inline-block text-sm font-medium text-brand-700 underline">Open the landing page</a>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          {!firebaseConfigured && window.location.pathname.startsWith('/app') ? <ConfigMissing /> : <RouterProvider router={router} />}
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>
);
