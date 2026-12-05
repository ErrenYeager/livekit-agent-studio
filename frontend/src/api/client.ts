export interface HealthResponse {
  status: 'ok' | 'degraded';
  livekit: {
    url: string;
    server: {
      status: 'ok' | 'error';
      active_rooms: number;
      error: string | null;
    };
    sip: {
      status: 'ok' | 'error';
      inbound_trunks: number;
      dispatch_rules: number;
      error: string | null;
    };
  };
  database: {
    status: 'ok' | 'unreachable';
    pgvector: boolean;
    error: string | null;
  };
}

export interface CatalogOption {
  id: string;
  label: string;
}

export interface CatalogProvider {
  provider: string;
  label: string;
  configured: boolean;
  models: CatalogOption[];
  voices?: CatalogOption[];
}

export interface ModelCatalog {
  stt: CatalogProvider[];
  llm: CatalogProvider[];
  tts: CatalogProvider[];
  sts: CatalogProvider[];
}

export type PipelineMode = 'pipeline' | 'sts';

export interface Agent {
  id: string;
  name: string;
  description: string;
  system_prompt: string;
  welcome_greeting: string;
  greeting_enabled: boolean;
  pipeline_mode: PipelineMode;
  stt_provider: string;
  stt_model: string;
  stt_language: string;
  llm_provider: string;
  llm_model: string;
  temperature: number;
  tts_provider: string;
  tts_model: string;
  tts_voice: string;
  sts_provider: string;
  sts_model: string;
  sts_voice: string;
  allow_interruptions: boolean;
  noise_cancellation: boolean;
  max_call_duration_sec: number;
  rag_enabled: boolean;
  rag_top_k: number;
  created_at: string;
  updated_at: string;
}

export type AgentPayload = Omit<Agent, 'id' | 'created_at' | 'updated_at'>;

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return res.json() as Promise<HealthResponse>;
}

export async function fetchModelCatalog(): Promise<ModelCatalog> {
  const res = await fetch('/api/models/catalog');
  if (!res.ok) {
    throw new Error(`Model catalog failed with status ${res.status}`);
  }
  return res.json() as Promise<ModelCatalog>;
}

export async function fetchAgents(): Promise<Agent[]> {
  const res = await fetch('/api/agents');
  if (!res.ok) {
    throw new Error(`Failed to fetch agents: ${res.status}`);
  }
  return res.json() as Promise<Agent[]>;
}

export async function createAgent(payload: AgentPayload): Promise<Agent> {
  const res = await fetch('/api/agents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Failed to create agent: ${res.status}`);
  }
  return res.json() as Promise<Agent>;
}
