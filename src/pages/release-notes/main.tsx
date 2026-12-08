import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import '../../icons';
import GlobalErrorBoundary from '../../ui/components/GlobalErrorBoundary';
import ReleaseNotesApp from './ReleaseNotesApp';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <GlobalErrorBoundary
      title="LaQta Crash"
      message="The release notes page crashed. Please reload the page."
      hint="If this keeps happening, try restarting Chrome."
      reloadLabel="Reload Page"
      logLabel="[Release notes crash]"
    >
      <ReleaseNotesApp />
    </GlobalErrorBoundary>
  </StrictMode>
);
