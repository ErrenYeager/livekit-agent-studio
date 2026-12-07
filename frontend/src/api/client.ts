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
export type TransferDestinationType = 'phone' | 'sip' | 'agent';

export interface TransferRule {
  id: string;
  name: string;
  situation: string;
  destination_type: TransferDestinationType;
  destination: string;
  pre_transfer_message: string;
  confirm_before_transfer: boolean;
  play_dialtone: boolean;
  ringing_timeout_sec: number;
  enabled: boolean;
}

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
  document_ids: string[];
  transfer_enabled: boolean;
  transfer_rules: TransferRule[];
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
    throw new Error(await parseErrorDetail(res, `Failed to create agent: ${res.status}`));
  }
  return res.json() as Promise<Agent>;
}

export async function updateAgent(
  agentId: string,
  payload: Partial<AgentPayload>,
): Promise<Agent> {
  const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, `Failed to update agent: ${res.status}`));
  }
  return res.json() as Promise<Agent>;
}

export async function deleteAgent(agentId: string): Promise<void> {
  const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, `Failed to delete agent: ${res.status}`));
  }
}

// --- RAG Knowledge Documents ---

export interface KnowledgeDocument {
  id: string;
  agent_ids: string[];
  filename: string;
  mime_type: string;
  file_size: number;
  status: 'pending' | 'indexing' | 'ready' | 'failed';
  chunk_count: number;
  error_message: string | null;
  created_at: string;
}

export interface RagChunkResult {
  document_id: string;
  filename: string;
  chunk_index: number;
  content: string;
  score: number;
}

export interface DocumentContent {
  id: string;
  filename: string;
  status: string;
  chunk_count: number;
  content: string | null;
  total_length: number;
  offset: number;
  has_more: boolean;
  chunks: Array<{ chunk_index: number; content: string }>;
}

export async function fetchDocumentContent(
  docId: string,
  offset = 0,
  limit = 50000,
): Promise<DocumentContent> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/content?${params.toString()}`,
  );
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<DocumentContent>;
}

export async function fetchAllDocuments(): Promise<KnowledgeDocument[]> {
  const res = await fetch('/api/documents');
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<KnowledgeDocument[]>;
}

export async function fetchDocuments(agentId: string): Promise<KnowledgeDocument[]> {
  const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/documents`);
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<KnowledgeDocument[]>;
}

export async function uploadDocument(
  file: File,
  agentIds: string[] = [],
): Promise<KnowledgeDocument> {
  const form = new FormData();
  form.append('file', file);
  for (const agentId of agentIds) {
    form.append('agent_ids', agentId);
  }
  const res = await fetch('/api/documents', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<KnowledgeDocument>;
}

export async function updateDocumentAgents(
  docId: string,
  agentIds: string[],
): Promise<KnowledgeDocument> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/agents`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent_ids: agentIds }),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<KnowledgeDocument>;
}

export async function deleteDocument(docId: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
}

export async function queryAgentRag(
  agentId: string,
  query: string,
  topK = 4,
): Promise<RagChunkResult[]> {
  const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/rag/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, top_k: topK }),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<RagChunkResult[]>;
}

// --- Browser Test Call & Call Monitor ---

export interface TestTokenResponse {
  url: string;
  token: string;
  room_name: string;
  agent_name: string;
}

export interface ActiveParticipant {
  sid: string;
  identity: string;
  name: string;
  kind: string;
  caller_number: string;
  called_number: string;
}

export interface ActiveCallRoom {
  sid: string;
  name: string;
  num_participants: number;
  creation_time: number;
  participants: ActiveParticipant[];
}

export interface TransferEvent {
  rule_id?: string;
  rule_name: string;
  destination_type: string;
  destination: string;
  reason?: string;
  status: string;
  detail?: string;
  timestamp?: string;
}

export interface CallLogEntry {
  id: string;
  room_name: string;
  agent_id: string | null;
  agent_name: string | null;
  caller_number: string;
  called_number: string;
  sip_trunk_id: string;
  started_at: string;
  ended_at: string | null;
  transcript: { role: string; text: string }[];
  transfer_events?: TransferEvent[];
}

export async function createAgentTestToken(agentId: string): Promise<TestTokenResponse> {
  const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/test-token`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<TestTokenResponse>;
}

export async function fetchActiveCalls(): Promise<ActiveCallRoom[]> {
  const res = await fetch('/api/calls/active');
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<ActiveCallRoom[]>;
}

export async function hangupActiveCall(roomName: string): Promise<void> {
  const res = await fetch(`/api/calls/active/${encodeURIComponent(roomName)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
}

export async function fetchCallLogs(limit = 50, agentId?: string): Promise<CallLogEntry[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (agentId) {
    params.set('agent_id', agentId);
  }
  const res = await fetch(`/api/calls/logs?${params.toString()}`);
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<CallLogEntry[]>;
}

// --- SIP Inbound Trunks ---

export interface InboundTrunk {
  sip_trunk_id: string;
  name?: string;
  numbers?: string[];
  allowed_numbers?: string[];
  allowed_addresses?: string[];
  auth_username?: string;
  has_auth_password?: boolean;
  krisp_enabled?: boolean;
  headers_to_attributes?: Record<string, string>;
  metadata?: string;
}

export interface InboundTrunkPayload {
  name: string;
  numbers: string[];
  allowed_numbers: string[];
  allowed_addresses: string[];
  auth_username: string;
  auth_password: string;
  krisp_enabled: boolean;
  headers_to_attributes?: Record<string, string>;
  metadata?: string;
  raw_json?: Record<string, unknown> | null;
}

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: string };
    return body.detail || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchInboundTrunks(): Promise<InboundTrunk[]> {
  const res = await fetch('/api/sip/inbound-trunks');
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<InboundTrunk[]>;
}

export async function createInboundTrunk(payload: InboundTrunkPayload): Promise<InboundTrunk> {
  const res = await fetch('/api/sip/inbound-trunks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<InboundTrunk>;
}

export async function updateInboundTrunk(
  trunkId: string,
  payload: InboundTrunkPayload,
): Promise<InboundTrunk> {
  const res = await fetch(`/api/sip/inbound-trunks/${encodeURIComponent(trunkId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<InboundTrunk>;
}

export async function deleteInboundTrunk(trunkId: string): Promise<void> {
  const res = await fetch(`/api/sip/inbound-trunks/${encodeURIComponent(trunkId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
}

// --- SIP Dispatch Rules ---

export interface DispatchRule {
  sip_dispatch_rule_id: string;
  name?: string;
  trunk_ids?: string[];
  hide_phone_number?: boolean;
  inbound_numbers?: string[];
  extracted_agent_id?: string | null;
  rule?: {
    dispatch_rule_individual?: {
      room_prefix?: string;
      pin?: string;
      no_randomness?: boolean;
    };
    dispatch_rule_callee?: {
      room_prefix?: string;
      pin?: string;
      randomize?: boolean;
    };
    dispatch_rule_direct?: {
      room_name?: string;
      pin?: string;
    };
  };
  room_config?: {
    agents?: {
      agent_name?: string;
      metadata?: string;
    }[];
  };
}

export interface DispatchRulePayload {
  name: string;
  trunk_ids: string[];
  rule_type: 'individual' | 'callee' | 'direct';
  room_prefix: string;
  room_name: string;
  pin: string;
  no_randomness: boolean;
  randomize: boolean;
  hide_phone_number: boolean;
  inbound_numbers: string[];
  agent_id: string | null;
  agent_name: string;
  agent_metadata: string;
  raw_json?: Record<string, unknown> | null;
}

export async function fetchDispatchRules(): Promise<DispatchRule[]> {
  const res = await fetch('/api/sip/dispatch-rules');
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<DispatchRule[]>;
}

export async function createDispatchRule(payload: DispatchRulePayload): Promise<DispatchRule> {
  const res = await fetch('/api/sip/dispatch-rules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<DispatchRule>;
}

export async function updateDispatchRule(
  ruleId: string,
  payload: DispatchRulePayload,
): Promise<DispatchRule> {
  const res = await fetch(`/api/sip/dispatch-rules/${encodeURIComponent(ruleId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
  return res.json() as Promise<DispatchRule>;
}

export async function deleteDispatchRule(ruleId: string): Promise<void> {
  const res = await fetch(`/api/sip/dispatch-rules/${encodeURIComponent(ruleId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `HTTP ${res.status}`));
}
