import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import '../../icons';
import App from './App';
import { OverlayProvider } from './context/OverlayContext';
import { toErrorPayload } from '@/errors/laqtaErrors';
import useUIStore from '../../store/uiStore';

const mapSeverityToVariant = (severity?: 'info' | 'warning' | 'error') => {
  if (severity === 'warning') return 'warning';
  if (severity === 'info') return 'info';
  return 'error';
};

window.addEventListener('unhandledrejection', (event) => {
  const payload = toErrorPayload(event.reason, 'ui', {
    code: 'UNKNOWN',
    userMessage: 'Something went wrong in the popup.',
    severity: 'error',
  });
  const { showToast } = useUIStore.getState();
  showToast(payload.userMessage, mapSeverityToVariant(payload.severity));
});

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <OverlayProvider>
      <App />
    </OverlayProvider>
  </StrictMode>
);
