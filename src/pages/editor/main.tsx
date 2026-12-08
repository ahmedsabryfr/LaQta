import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import '../../icons';
import GlobalErrorBoundary from '../../ui/components/GlobalErrorBoundary';
import EditorApp from './EditorApp';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <GlobalErrorBoundary
      title="LaQta Editor Crash"
      message="The LaQta editor crashed. Please reload the page."
      hint="If the editor keeps crashing, reopen the capture or restart Chrome."
      reloadLabel="Reload Editor"
      logLabel="[Editor crash]"
    >
      <EditorApp />
    </GlobalErrorBoundary>
  </StrictMode>
);
