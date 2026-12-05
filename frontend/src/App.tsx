import { useCallback, useEffect, useState } from 'react';
import {
  fetchHealth,
  fetchModelCatalog,
  type HealthResponse,
  type ModelCatalog,
} from './api/client';
import { Sidebar, type NavTab } from './components/Sidebar';
import { AgentsPage } from './pages/AgentsPage';
import { CallsPage } from './pages/CallsPage';
import { DispatchRulesPage } from './pages/DispatchRulesPage';
import { InboundTrunksPage } from './pages/InboundTrunksPage';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage';
import { OverviewPage } from './pages/OverviewPage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [knowledgeAgentId, setKnowledgeAgentId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthData, catalogData] = await Promise.all([
        fetchHealth(),
        fetchModelCatalog().catch(() => null),
      ]);
      setHealth(healthData);
      setCatalog(catalogData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const isHealthy = health ? health.status === 'ok' : error ? false : null;

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      <Sidebar activeTab={activeTab} onSelect={setActiveTab} isHealthy={isHealthy} />
      <main className="flex-1 p-8">
        {activeTab === 'overview' ? (
          <OverviewPage
            health={health}
            catalog={catalog}
            loading={loading}
            error={error}
            onRefresh={() => void loadOverview()}
          />
        ) : activeTab === 'trunks' ? (
          <InboundTrunksPage />
        ) : activeTab === 'dispatch' ? (
          <DispatchRulesPage />
        ) : activeTab === 'agents' ? (
          <AgentsPage
            onOpenKnowledge={(agentId) => {
              setKnowledgeAgentId(agentId);
              setActiveTab('knowledge');
            }}
          />
        ) : activeTab === 'knowledge' ? (
          <KnowledgeBasePage initialAgentId={knowledgeAgentId} />
        ) : (
          <CallsPage />
        )}
      </main>
    </div>
  );
}

export default App;
