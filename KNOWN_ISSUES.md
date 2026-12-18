# QueryAtlas Known Issues

1. **Oxlint Warnings (Non-blocking):** 8 `react(set-state-in-effect)` / `react(only-export-components)` warnings remain in `frontend/` (0 errors).
2. **ECharts Chunk Size:** Lazy-loaded `echarts` chunk is `1,111.64 kB` (`368.14 kB` gzip); it is only fetched when visiting `Performance`, `Scale Explorer`, or `Comparison Studio`, not on initial Overview load.
3. **Internal Identifiers:** Backend DB/role/API module identifiers (`planscope_meta`, `planscope_lab`, `planScopeApi.ts`) are preserved for compatibility as documented in the handoff specification, while all visible UI branding uses **QueryAtlas**.
