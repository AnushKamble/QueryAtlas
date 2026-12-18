import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/shell/AppShell';
import { StatePanel } from './components/ui/StatePanel';
import { ConnectionProvider } from './context/ConnectionContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { OverviewPage } from './pages/OverviewPage';

const QueryLabPage = lazy(() => import('./pages/QueryLabPage').then((m) => ({ default: m.QueryLabPage })));
const ScenariosPage = lazy(() => import('./pages/ScenariosPage').then((m) => ({ default: m.ScenariosPage })));
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })));
const ExperimentsPage = lazy(() => import('./pages/ExperimentsPage').then((m) => ({ default: m.ExperimentsPage })));
const LearnPage = lazy(() => import('./pages/LearnPage').then((m) => ({ default: m.LearnPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function RouteLoadingFallback() {
  return (
    <div style={{ padding: 28 }}>
      <StatePanel
        variant="loading"
        title="Loading QueryAtlas workspace..."
        description="Preparing page components."
      />
    </div>
  );
}

export function App() {
  return (
    <PreferencesProvider>
      <ConnectionProvider>
        <BrowserRouter>
          <AppShell>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/lab" element={<QueryLabPage />} />
                <Route path="/scenarios" element={<ScenariosPage />} />
                <Route path="/scenarios/:scenarioId" element={<ScenariosPage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/compare/:leftRunId/:rightRunId" element={<ComparePage />} />
                <Route path="/experiments" element={<ExperimentsPage />} />
                <Route path="/experiments/:runId" element={<ExperimentsPage />} />
                <Route path="/learn" element={<LearnPage />} />
                <Route path="/learn/operators/:operatorType" element={<LearnPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AppShell>
        </BrowserRouter>
      </ConnectionProvider>
    </PreferencesProvider>
  );
}

export default App;
