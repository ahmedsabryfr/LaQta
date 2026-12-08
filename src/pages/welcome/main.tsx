import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import { addCollection, type IconifyJSON } from '@iconify/react/offline';
import mdiIcons from '../../icons/mdi.json';
import GlobalErrorBoundary from '../../ui/components/GlobalErrorBoundary';
import WelcomePage from './WelcomePage';
import './welcome.css';

// The welcome page only uses mdi icons (the GitHub mark and support pills), so it registers that subset alone
// and keeps the 25 kB line-md collection out of its bundle.
addCollection(mdiIcons as IconifyJSON);

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <GlobalErrorBoundary
      title="LaQta Crash"
      message="The LaQta welcome page crashed. Please reload the page."
      hint="If this keeps happening, try restarting Chrome."
      reloadLabel="Reload Page"
      logLabel="[Welcome crash]"
    >
      <WelcomePage />
    </GlobalErrorBoundary>
  </StrictMode>
);
