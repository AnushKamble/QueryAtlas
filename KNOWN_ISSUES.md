# PlanScope Known Issues

- **Chunk Size Warning in Vite Build:** `vite build` currently emits a single large JS bundle (~1.8 MB) because `@monaco-editor/react`, `echarts`, and `@xyflow/react` are bundled together. Non-blocking; can be improved with `manualChunks` if needed.
- **No Live Backend Yet:** Frontend currently runs against `MockPlanScopeApi` until Phase 8 wires `VITE_USE_REAL_API=true` to FastAPI.
