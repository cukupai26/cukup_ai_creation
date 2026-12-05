import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { MonitoringErrorBoundary } from './components/MonitoringErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <MonitoringErrorBoundary>
    <App />
  </MonitoringErrorBoundary>
);
