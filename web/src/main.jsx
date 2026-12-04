import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import { ServiceContainer } from './presentation/ServiceContainer';
import { ErrorBoundary, AppErrorFallback } from './presentation/components/ErrorBoundary';
import { SessionGate } from './presentation/session/SessionGate';
import './index.css';
// Sky blue and white over the base tokens — see the file for why.
import './presentation/theme/sky-theme.css';
// 44 px targets where the pointer is a finger (SRS 8.3.1).
import './presentation/theme/touch-targets.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing from index.html.');

createRoot(container).render(
  <StrictMode>
    {/* Backstop for anything a per-marker boundary does not cover. Without it,
        React unmounts the entire tree on an uncaught render error and the user
        sees a blank page with no explanation and no way forward. */}
    <ErrorBoundary label="app" fallback={(error) => <AppErrorFallback error={error} />}>
      {/* The composition root. Swap implementations here and nowhere else. */}
      <ServiceContainer>
        {/* Sign-in and project choice, in server mode. Browser mode passes
            straight through. */}
        <SessionGate>
          <App />
        </SessionGate>
      </ServiceContainer>
    </ErrorBoundary>
  </StrictMode>,
);
