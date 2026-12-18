import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/shell/AppShell';
import { PreferencesProvider } from './context/PreferencesContext';
import { ComparePage } from './pages/ComparePage';
import { ExperimentsPage } from './pages/ExperimentsPage';
import { LearnPage } from './pages/LearnPage';
import { OverviewPage } from './pages/OverviewPage';
import { QueryLabPage } from './pages/QueryLabPage';
import { ScenariosPage } from './pages/ScenariosPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <PreferencesProvider>
      <BrowserRouter>
        <AppShell>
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
        </AppShell>
      </BrowserRouter>
    </PreferencesProvider>
  );
}

export default App;
