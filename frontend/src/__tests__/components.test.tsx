import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NodeInspector } from '../components/inspector/NodeInspector';
import { PreferencesProvider } from '../context/PreferencesContext';
import { ComparePage } from '../pages/ComparePage';
import { QueryLabPage } from '../pages/QueryLabPage';
import type { PlanNode } from '../types/planscope';

// Mock Monaco Editor for jsdom
vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value: string }) => <pre data-testid="monaco-mock">{value}</pre>,
}));

// Mock ECharts for jsdom
vi.mock('echarts', () => ({
  init: () => ({
    setOption: () => {},
    resize: () => {},
    dispose: () => {},
  }),
}));

describe('PlanScope UI components', () => {
  it('NodeInspector shows empty state and renders missing metrics as Not provided', () => {
    const empty = render(
      <MemoryRouter>
        <NodeInspector node={null} allNodes={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Select a plan node to inspect its operation/i)).toBeInTheDocument();
    empty.unmount();

    const partialNode: PlanNode = {
      id: 'root',
      parentId: null,
      childIndex: 0,
      nodeType: 'Seq Scan',
      relationName: 'orders',
      startupCost: 0,
      totalCost: 1830.5,
      planRows: 100,
      actualRows: 450,
      actualLoops: 1,
      actualTotalTimeMs: 14.2,
      // sharedReadBlocks intentionally omitted!
      children: [],
      rawFields: { 'Node Type': 'Seq Scan' },
    };

    render(
      <MemoryRouter>
        <NodeInspector node={partialNode} allNodes={[partialNode]} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Seq Scan')).toBeInTheDocument();
    expect(screen.getByText(/1,830\.5 cost units/i)).toBeInTheDocument();
    expect(screen.getAllByText('Not provided').length).toBeGreaterThan(0);
  });

  it('QueryLabPage runs a mock scenario, displays DEMO FIXTURE, and marks stale on scale change', async () => {
    render(
      <PreferencesProvider>
        <MemoryRouter initialEntries={['/lab']}>
          <Routes>
            <Route path="/lab" element={<QueryLabPage />} />
          </Routes>
        </MemoryRouter>
      </PreferencesProvider>,
    );

    const runBtn = await screen.findByTestId('run-scenario-btn');
    fireEvent.click(runBtn);

    await waitFor(
      () => {
        expect(screen.getByTestId('run-status-chip')).toHaveTextContent(/Complete/i);
      },
      { timeout: 3000 },
    );

    expect(screen.getByText(/DEMO FIXTURE · MOCK MODE/i)).toBeInTheDocument();

    // Change scale to 1K -> should mark previous result stale
    fireEvent.click(screen.getByRole('button', { name: '1K' }));
    expect(await screen.findByTestId('stale-config-banner')).toBeInTheDocument();
  });

  it('ComparePage warns when comparing runs from different scenarios', async () => {
    render(
      <PreferencesProvider>
        <MemoryRouter initialEntries={['/compare/run-demo-cust-baseline-100k/run-demo-cat-broad-100k']}>
          <Routes>
            <Route path="/compare/:leftRunId/:rightRunId" element={<ComparePage />} />
          </Routes>
        </MemoryRouter>
      </PreferencesProvider>,
    );

    const warning = await screen.findByTestId('compare-compatibility-warning', {}, { timeout: 3000 });
    expect(warning).toHaveTextContent(/different scenarios/i);
  });
});
