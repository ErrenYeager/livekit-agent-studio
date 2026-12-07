import { useCallback, useEffect, useState } from 'react';
import { Bot, FileText, PhoneCall, PhoneForwarded, Plus, Save, Trash2 } from 'lucide-react';
import {
  createAgent,
  createAgentTestToken,
  deleteAgent,
  fetchAgents,
  fetchAllDocuments,
  fetchModelCatalog,
  updateAgent,
  type Agent,
  type AgentPayload,
  type CatalogProvider,
  type KnowledgeDocument,
  type ModelCatalog,
  type PipelineMode,
  type TestTokenResponse,
  type TransferDestinationType,
  type TransferRule,
} from '../api/client';
import { TestCallModal } from '../components/TestCallModal';

interface AgentsPageProps {
  onOpenKnowledge: (agentId: string) => void;
}

const DEFAULT_PAYLOAD: AgentPayload = {
  name: 'New Telephony Agent',
  description: '',
  system_prompt:
    'You are a concise, helpful telephony voice assistant. Answer clearly in natural spoken sentences without markdown or bullet points.',
  welcome_greeting: 'Hello! Thanks for calling. How can I help you today?',
  greeting_enabled: true,
  pipeline_mode: 'pipeline',
  stt_provider: 'deepgram',
  stt_model: 'nova-3',
  stt_language: 'en',
  llm_provider: 'openai',
  llm_model: 'gpt-4o-mini',
  temperature: 0.7,
  tts_provider: 'cartesia',
  tts_model: 'sonic-2',
  tts_voice: 'f786b574-daa5-4673-aa0c-cbe3e8534c02',
  sts_provider: 'openai',
  sts_model: 'gpt-4o-realtime-preview',
  sts_voice: 'alloy',
  allow_interruptions: true,
  noise_cancellation: false,
  max_call_duration_sec: 1800,
  rag_enabled: false,
  rag_top_k: 4,
  document_ids: [],
  transfer_enabled: false,
  transfer_rules: [],
};

function makeEmptyTransferRule(): TransferRule {
  const uid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return {
    id: `rule-${uid}`,
    name: '',
    situation: '',
    destination_type: 'phone',
    destination: '',
    pre_transfer_message: '',
    confirm_before_transfer: true,
    play_dialtone: false,
    ringing_timeout_sec: 30,
    enabled: true,
  };
}

function toAgentForm(agent: Agent): AgentPayload {
  return {
    ...agent,
    transfer_enabled: Boolean(agent.transfer_enabled),
    transfer_rules: (agent.transfer_rules ?? []).map((r) => ({ ...r })),
  };
}

function findProvider(list: CatalogProvider[] | undefined, provider: string) {
  return list?.find((p) => p.provider === provider);
}

export function AgentsPage({ onOpenKnowledge }: AgentsPageProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<AgentPayload>(DEFAULT_PAYLOAD);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingCall, setTestingCall] = useState(false);
  const [testSession, setTestSession] = useState<TestTokenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agentList, cat, docList] = await Promise.all([
        fetchAgents(),
        fetchModelCatalog().catch(() => null),
        fetchAllDocuments().catch(() => []),
      ]);
      setAgents(agentList);
      setCatalog(cat);
      setDocuments(docList);
      if (agentList.length > 0) {
        const first = agentList[0];
        setSelectedId(first.id);
        setForm(toAgentForm(first));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectAgent = (agent: Agent) => {
    setSelectedId(agent.id);
    setForm(toAgentForm(agent));
    setSavedNotice(null);
    setError(null);
  };

  const startNew = () => {
    setSelectedId(null);
    setForm({ ...DEFAULT_PAYLOAD, document_ids: [], transfer_rules: [] });
    setSavedNotice(null);
    setError(null);
  };

  const addTransferRule = () => {
    setForm((prev) => ({
      ...prev,
      transfer_rules: [...prev.transfer_rules, makeEmptyTransferRule()],
    }));
  };

  const updateTransferRule = (index: number, patch: Partial<TransferRule>) => {
    setForm((prev) => ({
      ...prev,
      transfer_rules: prev.transfer_rules.map((rule, idx) =>
        idx === index ? { ...rule, ...patch } : rule,
      ),
    }));
  };

  const removeTransferRule = (index: number) => {
    setForm((prev) => ({
      ...prev,
      transfer_rules: prev.transfer_rules.filter((_, idx) => idx !== index),
    }));
  };

  const toggleDocument = (docId: string) => {
    setForm((prev) => {
      const exists = prev.document_ids.includes(docId);
      return {
        ...prev,
        document_ids: exists
          ? prev.document_ids.filter((id) => id !== docId)
          : [...prev.document_ids, docId],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      if (selectedId) {
        const updated = await updateAgent(selectedId, form);
        setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        setForm(toAgentForm(updated));
        setSavedNotice('Agent saved.');
      } else {
        const created = await createAgent(form);
        setAgents((prev) => [created, ...prev]);
        setSelectedId(created.id);
        setForm(toAgentForm(created));
        setSavedNotice('Agent created.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save agent');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    if (!confirm(`Delete agent "${form.name}" and its RAG documents?`)) return;
    try {
      await deleteAgent(selectedId);
      const remaining = agents.filter((a) => a.id !== selectedId);
      setAgents(remaining);
      if (remaining.length > 0) {
        selectAgent(remaining[0]);
      } else {
        startNew();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete agent');
    }
  };

  const handleTestInBrowser = async () => {
    if (!selectedId) return;
    setTestingCall(true);
    setError(null);
    try {
      const tok = await createAgentTestToken(selectedId);
      setTestSession(tok);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start browser test call');
    } finally {
      setTestingCall(false);
    }
  };

  const sttProv = findProvider(catalog?.stt, form.stt_provider);
  const llmProv = findProvider(catalog?.llm, form.llm_provider);
  const ttsProv = findProvider(catalog?.tts, form.tts_provider);
  const stsProv = findProvider(catalog?.sts, form.sts_provider);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Telephony Agents
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure STT-LLM-TTS pipelines or Speech-to-Speech (STS) models, prompts, and RAG.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 hover:bg-cyan-400"
        >
          <Plus className="h-4 w-4" />
          New Agent
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Agent List */}
        <div className="space-y-2 lg:col-span-4">
          {loading ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 text-center text-sm text-zinc-500">
              Loading agents...
            </div>
          ) : agents.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 text-center text-sm text-zinc-500">
              <Bot className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
              No agents yet. Create your first agent on the right.
            </div>
          ) : (
            agents.map((a) => {
              const active = a.id === selectedId;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => selectAgent(a)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-cyan-500/60 bg-zinc-900'
                      : 'border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-100">{a.name}</span>
                    <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                      {a.pipeline_mode}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs text-zinc-400">
                    {a.pipeline_mode === 'sts'
                      ? `${a.sts_provider} / ${a.sts_model}`
                      : `${a.stt_provider} → ${a.llm_model} → ${a.tts_provider}`}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {a.rag_enabled && (
                      <span className="inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        RAG Enabled
                      </span>
                    )}
                    {a.transfer_enabled && (a.transfer_rules?.some((r) => r.enabled) ?? false) && (
                      <span className="inline-block rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                        Call Transfer ({a.transfer_rules.filter((r) => r.enabled).length})
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Agent Editor */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="space-y-5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 lg:col-span-8"
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <h2 className="text-base font-semibold text-zinc-100">
              {selectedId ? `Edit: ${form.name}` : 'Create New Agent'}
            </h2>
            <div className="flex items-center gap-2">
              {selectedId && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleTestInBrowser()}
                    disabled={testingCall}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    {testingCall ? 'Connecting...' : 'Test in Browser'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenKnowledge(selectedId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Knowledge Base
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/60 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>

          {savedNotice && (
            <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-300">
              {savedNotice}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-300">Agent Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300">Pipeline Mode</label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(['pipeline', 'sts'] as PipelineMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm({ ...form, pipeline_mode: mode })}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      form.pipeline_mode === mode
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {mode === 'pipeline' ? 'STT → LLM → TTS' : 'STS (Realtime)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {form.pipeline_mode === 'pipeline' ? (
            <div className="grid gap-4 rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 md:grid-cols-3">
              {/* STT */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">Speech-to-Text (STT)</div>
                <select
                  value={form.stt_provider}
                  onChange={(e) => {
                    const prov = findProvider(catalog?.stt, e.target.value);
                    setForm({
                      ...form,
                      stt_provider: e.target.value,
                      stt_model: prov?.models[0]?.id ?? form.stt_model,
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(catalog?.stt ?? []).map((p) => (
                    <option key={p.provider} value={p.provider}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <select
                  value={form.stt_model}
                  onChange={(e) => setForm({ ...form, stt_model: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(sttProv?.models ?? [{ id: form.stt_model, label: form.stt_model }]).map(
                    (m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ),
                  )}
                </select>
              </div>

              {/* LLM */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">Language Model (LLM)</div>
                <select
                  value={form.llm_provider}
                  onChange={(e) => {
                    const prov = findProvider(catalog?.llm, e.target.value);
                    setForm({
                      ...form,
                      llm_provider: e.target.value,
                      llm_model: prov?.models[0]?.id ?? form.llm_model,
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(catalog?.llm ?? []).map((p) => (
                    <option key={p.provider} value={p.provider}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <select
                  value={form.llm_model}
                  onChange={(e) => setForm({ ...form, llm_model: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(llmProv?.models ?? [{ id: form.llm_model, label: form.llm_model }]).map(
                    (m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ),
                  )}
                </select>
              </div>

              {/* TTS */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">Text-to-Speech (TTS)</div>
                <select
                  value={form.tts_provider}
                  onChange={(e) => {
                    const prov = findProvider(catalog?.tts, e.target.value);
                    setForm({
                      ...form,
                      tts_provider: e.target.value,
                      tts_model: prov?.models[0]?.id ?? form.tts_model,
                      tts_voice: prov?.voices?.[0]?.id ?? '',
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(catalog?.tts ?? []).map((p) => (
                    <option key={p.provider} value={p.provider}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <select
                  value={form.tts_model}
                  onChange={(e) => setForm({ ...form, tts_model: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(ttsProv?.models ?? [{ id: form.tts_model, label: form.tts_model }]).map(
                    (m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ),
                  )}
                </select>
                <input
                  type="text"
                  value={form.tts_voice}
                  onChange={(e) => setForm({ ...form, tts_voice: e.target.value })}
                  placeholder="Voice ID / name"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-4 rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400">STS Provider</label>
                <select
                  value={form.sts_provider}
                  onChange={(e) => {
                    const prov = findProvider(catalog?.sts, e.target.value);
                    setForm({
                      ...form,
                      sts_provider: e.target.value,
                      sts_model: prov?.models[0]?.id ?? form.sts_model,
                      sts_voice: prov?.voices?.[0]?.id ?? form.sts_voice,
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(catalog?.sts ?? []).map((p) => (
                    <option key={p.provider} value={p.provider}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400">Realtime Model</label>
                <select
                  value={form.sts_model}
                  onChange={(e) => setForm({ ...form, sts_model: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(stsProv?.models ?? [{ id: form.sts_model, label: form.sts_model }]).map(
                    (m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400">Voice</label>
                <select
                  value={form.sts_voice}
                  onChange={(e) => setForm({ ...form, sts_voice: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {(stsProv?.voices ?? [{ id: form.sts_voice, label: form.sts_voice }]).map(
                    (v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-300">Welcome Greeting</label>
              <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={form.greeting_enabled}
                  onChange={(e) => setForm({ ...form, greeting_enabled: e.target.checked })}
                  className="rounded border-zinc-700 bg-zinc-900"
                />
                Speak on call answer
              </label>
            </div>
            <input
              type="text"
              disabled={!form.greeting_enabled}
              value={form.welcome_greeting}
              onChange={(e) => setForm({ ...form, welcome_greeting: e.target.value })}
              className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 disabled:opacity-40 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">System Prompt</label>
            <textarea
              rows={6}
              value={form.system_prompt}
              onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
              className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.rag_enabled}
                  onChange={(e) => setForm({ ...form, rag_enabled: e.target.checked })}
                  className="rounded border-zinc-700 bg-zinc-900"
                />
                Enable RAG Knowledge Base
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.transfer_enabled}
                  onChange={(e) => setForm({ ...form, transfer_enabled: e.target.checked })}
                  className="rounded border-zinc-700 bg-zinc-900"
                />
                Enable Call Transfers
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.allow_interruptions}
                  onChange={(e) => setForm({ ...form, allow_interruptions: e.target.checked })}
                  className="rounded border-zinc-700 bg-zinc-900"
                />
                Allow Interruptions
              </label>
              {form.rag_enabled && (
                <label className="flex items-center gap-2">
                  Top-K:
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.rag_top_k}
                    onChange={(e) =>
                      setForm({ ...form, rag_top_k: Number(e.target.value) || 4 })
                    }
                    className="w-16 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-100"
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : selectedId ? 'Save Agent' : 'Create Agent'}
            </button>
          </div>

          {form.transfer_enabled && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                    <PhoneForwarded className="h-3.5 w-3.5 text-cyan-400" />
                    Call Transfer Rules ({form.transfer_rules.length})
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Define situations when this agent should automatically transfer the call to a phone number, extension, SIP URI, or another agent.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addTransferRule}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Transfer Rule
                </button>
              </div>

              {form.transfer_rules.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
                  No transfer rules configured yet. Click &ldquo;Add Transfer Rule&rdquo; to define a situation and destination.
                </div>
              ) : (
                <div className="space-y-3">
                  {form.transfer_rules.map((rule, idx) => {
                    const otherAgents = agents.filter((a) => a.id !== selectedId);
                    const targetAgent =
                      rule.destination_type === 'agent'
                        ? otherAgents.find((a) => a.id === rule.destination)
                        : undefined;
                    const modeMismatch =
                      targetAgent && targetAgent.pipeline_mode !== form.pipeline_mode;

                    return (
                      <div
                        key={rule.id}
                        className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex-1 min-w-[180px]">
                            <label className="block text-[11px] font-medium text-zinc-400">
                              Rule Label
                            </label>
                            <input
                              type="text"
                              required
                              value={rule.name}
                              onChange={(e) =>
                                updateTransferRule(idx, { name: e.target.value })
                              }
                              placeholder="e.g. Billing Department or Sales Ext 101"
                              className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-3 pt-4">
                            <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                              <input
                                type="checkbox"
                                checked={rule.enabled}
                                onChange={(e) =>
                                  updateTransferRule(idx, { enabled: e.target.checked })
                                }
                                className="rounded border-zinc-700 bg-zinc-900"
                              />
                              Enabled
                            </label>
                            <button
                              type="button"
                              onClick={() => removeTransferRule(idx)}
                              aria-label="Remove transfer rule"
                              className="rounded p-1.5 text-zinc-500 hover:bg-red-950/50 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-400">
                              Destination Type
                            </label>
                            <select
                              value={rule.destination_type}
                              onChange={(e) => {
                                const nextType = e.target.value as TransferDestinationType;
                                updateTransferRule(idx, {
                                  destination_type: nextType,
                                  destination:
                                    nextType === 'agent' ? (otherAgents[0]?.id ?? '') : '',
                                });
                              }}
                              className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                            >
                              <option value="phone">Phone / Extension</option>
                              <option value="sip">SIP URI</option>
                              <option value="agent">Another Agent</option>
                            </select>
                          </div>

                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-medium text-zinc-400">
                              Destination
                            </label>
                            {rule.destination_type === 'agent' ? (
                              <>
                                <select
                                  required
                                  value={rule.destination}
                                  onChange={(e) =>
                                    updateTransferRule(idx, { destination: e.target.value })
                                  }
                                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                                >
                                  <option value="">Select target agent...</option>
                                  {otherAgents.map((other) => (
                                    <option key={other.id} value={other.id}>
                                      {other.name} ({other.pipeline_mode})
                                    </option>
                                  ))}
                                </select>
                                {modeMismatch && (
                                  <p className="mt-1 text-[11px] text-amber-400">
                                    Note: Target agent uses {targetAgent.pipeline_mode} mode; handoff will update prompt & tools on the active session.
                                  </p>
                                )}
                              </>
                            ) : (
                              <input
                                type="text"
                                required
                                value={rule.destination}
                                onChange={(e) =>
                                  updateTransferRule(idx, { destination: e.target.value })
                                }
                                placeholder={
                                  rule.destination_type === 'sip'
                                    ? 'sip:100@freepbx.local'
                                    : '+15105550123 or 100'
                                }
                                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                              />
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Situation (When to Transfer)
                          </label>
                          <textarea
                            rows={2}
                            required
                            value={rule.situation}
                            onChange={(e) =>
                              updateTransferRule(idx, { situation: e.target.value })
                            }
                            placeholder="e.g. Caller asks about billing, invoices, refunds, or requests to speak with a human."
                            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Pre-Transfer Message (Optional)
                          </label>
                          <input
                            type="text"
                            value={rule.pre_transfer_message}
                            onChange={(e) =>
                              updateTransferRule(idx, {
                                pre_transfer_message: e.target.value,
                              })
                            }
                            placeholder="e.g. One moment while I transfer you to our billing team."
                            className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={rule.confirm_before_transfer}
                              onChange={(e) =>
                                updateTransferRule(idx, {
                                  confirm_before_transfer: e.target.checked,
                                })
                              }
                              className="rounded border-zinc-700 bg-zinc-900"
                            />
                            Confirm with caller first
                          </label>

                          {rule.destination_type !== 'agent' && (
                            <>
                              <label className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={rule.play_dialtone}
                                  onChange={(e) =>
                                    updateTransferRule(idx, {
                                      play_dialtone: e.target.checked,
                                    })
                                  }
                                  className="rounded border-zinc-700 bg-zinc-900"
                                />
                                Play dialtone
                              </label>
                              <label className="flex items-center gap-1.5">
                                Ring timeout (s):
                                <input
                                  type="number"
                                  min={5}
                                  max={120}
                                  value={rule.ringing_timeout_sec}
                                  onChange={(e) =>
                                    updateTransferRule(idx, {
                                      ringing_timeout_sec: Math.max(
                                        5,
                                        Math.min(120, Number(e.target.value) || 30),
                                      ),
                                    })
                                  }
                                  className="w-16 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-100"
                                />
                              </label>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {form.rag_enabled && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Assigned RAG Documents ({form.document_ids.length})
                </span>
                <span className="text-[11px] text-zinc-500">
                  Select which knowledge base documents this agent can access
                </span>
              </div>
              {documents.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No documents uploaded yet. Upload documents in the RAG Knowledge tab first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {documents.map((doc) => {
                    const selected = form.document_ids.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => toggleDocument(doc.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                        }`}
                      >
                        <FileText className="h-3 w-3" />
                        {doc.filename}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </form>
      </div>

      {testSession && (
        <TestCallModal session={testSession} onClose={() => setTestSession(null)} />
      )}
    </div>
  );
}
