import { useCallback, useEffect, useState } from 'react';
import { fetchHealth, type HealthResponse } from './api/client';
import { Sidebar, type NavTab } from './components/Sidebar';
import { OverviewPage } from './pages/OverviewPage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const isHealthy = health ? health.status === 'ok' : error ? false : null;

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      <Sidebar activeTab={activeTab} onSelect={setActiveTab} isHealthy={isHealthy} />
      <main className="flex-1 p-8">
        {activeTab === 'overview' ? (
          <OverviewPage
            health={health}
            loading={loading}
            error={error}
            onRefresh={() => void loadHealth()}
          />
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-8 text-center">
            <h2 className="text-lg font-medium text-zinc-200 capitalize">{activeTab}</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Scheduled in upcoming phases. Phase 1 establishes LiveKit Server, SIP, and DB
              connectivity.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
