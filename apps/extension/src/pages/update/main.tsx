import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import GlobalErrorBoundary from '../../ui/components/GlobalErrorBoundary';
import UpdateApp from './UpdateApp';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <GlobalErrorBoundary
      title="LaQta Crash"
      message="The update page crashed. Please reload the page."
      hint="Nothing was changed. You can download the zip from GitHub and unzip it over your LaQta folder."
      reloadLabel="Reload Page"
      logLabel="[Update page crash]"
    >
      <UpdateApp />
    </GlobalErrorBoundary>
  </StrictMode>
);
