import { getAdvisorAnalysis } from './simulation.js';

self.addEventListener('message', event => {
  const { id, type, state, draft } = event.data || {};
  if (type !== 'advise' || !state) return;
  try {
    const analysis = getAdvisorAnalysis(state, draft || state.allocations);
    self.postMessage({ id, ok: true, analysis });
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || String(error) });
  }
});
