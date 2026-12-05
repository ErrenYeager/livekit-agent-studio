import { useCallback, useEffect, useState } from 'react';
import { GitBranch, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  createDispatchRule,
  deleteDispatchRule,
  fetchAgents,
  fetchDispatchRules,
  fetchInboundTrunks,
  updateDispatchRule,
  type Agent,
  type DispatchRule,
  type DispatchRulePayload,
  type InboundTrunk,
} from '../api/client';

function describeRule(rule: DispatchRule): string {
  if (rule.rule?.dispatch_rule_individual) {
    return `Individual (prefix: "${rule.rule.dispatch_rule_individual.room_prefix ?? ''}")`;
  }
  if (rule.rule?.dispatch_rule_callee) {
    return `Callee (prefix: "${rule.rule.dispatch_rule_callee.room_prefix ?? ''}")`;
  }
  if (rule.rule?.dispatch_rule_direct) {
    return `Direct (room: "${rule.rule.dispatch_rule_direct.room_name ?? ''}")`;
  }
  return 'Custom';
}

export function DispatchRulesPage() {
  const [rules, setRules] = useState<DispatchRule[]>([]);
  const [trunks, setTrunks] = useState<InboundTrunk[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<'form' | 'json'>('form');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [selectedTrunkIds, setSelectedTrunkIds] = useState<string[]>([]);
  const [ruleType, setRuleType] = useState<'individual' | 'callee' | 'direct'>('individual');
  const [roomPrefix, setRoomPrefix] = useState('call-');
  const [roomName, setRoomName] = useState('');
  const [pin, setPin] = useState('');
  const [noRandomness, setNoRandomness] = useState(false);
  const [hidePhoneNumber, setHidePhoneNumber] = useState(false);
  const [agentId, setAgentId] = useState<string>('');
  const [agentName, setAgentName] = useState('studio-telephony-agent');
  const [agentMetadata, setAgentMetadata] = useState('');
  const [rawJsonText, setRawJsonText] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rulesData, trunksData, agentsData] = await Promise.all([
        fetchDispatchRules(),
        fetchInboundTrunks(),
        fetchAgents().catch(() => [] as Agent[]),
      ]);
      setRules(rulesData);
      setTrunks(trunksData);
      setAgents(agentsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dispatch rules');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setEditorTab('form');
    setFormError(null);
    setName('');
    setSelectedTrunkIds([]);
    setRuleType('individual');
    setRoomPrefix('call-');
    setRoomName('');
    setPin('');
    setNoRandomness(false);
    setHidePhoneNumber(false);
    setAgentId(agents[0]?.id ?? '');
    setAgentName('studio-telephony-agent');
    setAgentMetadata('');
    setRawJsonText(
      JSON.stringify(
        {
          name: 'Inbound Telephony Rule',
          trunk_ids: [],
          rule: { dispatch_rule_individual: { room_prefix: 'call-' } },
          room_config: {
            agents: [
              {
                agent_name: 'studio-telephony-agent',
                metadata: '{"agent_id": ""}',
              },
            ],
          },
        },
        null,
        2,
      ),
    );
    setModalOpen(true);
  };

  const openEdit = (rule: DispatchRule) => {
    setEditingId(rule.sip_dispatch_rule_id);
    setEditorTab('form');
    setFormError(null);
    setName(rule.name ?? '');
    setSelectedTrunkIds(rule.trunk_ids ?? []);
    if (rule.rule?.dispatch_rule_callee) {
      setRuleType('callee');
      setRoomPrefix(rule.rule.dispatch_rule_callee.room_prefix ?? '');
      setPin(rule.rule.dispatch_rule_callee.pin ?? '');
    } else if (rule.rule?.dispatch_rule_direct) {
      setRuleType('direct');
      setRoomName(rule.rule.dispatch_rule_direct.room_name ?? '');
      setPin(rule.rule.dispatch_rule_direct.pin ?? '');
    } else {
      setRuleType('individual');
      setRoomPrefix(rule.rule?.dispatch_rule_individual?.room_prefix ?? 'call-');
      setPin(rule.rule?.dispatch_rule_individual?.pin ?? '');
      setNoRandomness(Boolean(rule.rule?.dispatch_rule_individual?.no_randomness));
    }
    setHidePhoneNumber(Boolean(rule.hide_phone_number));
    setAgentId(rule.extracted_agent_id ?? '');
    setAgentName(rule.room_config?.agents?.[0]?.agent_name ?? 'studio-telephony-agent');
    setAgentMetadata(rule.room_config?.agents?.[0]?.metadata ?? '');
    setRawJsonText(JSON.stringify(rule, null, 2));
    setModalOpen(true);
  };

  const toggleTrunk = (id: string) => {
    setSelectedTrunkIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      let payload: DispatchRulePayload;
      if (editorTab === 'json') {
        const parsed = JSON.parse(rawJsonText) as Record<string, unknown>;
        payload = {
          name: '',
          trunk_ids: [],
          rule_type: 'individual',
          room_prefix: 'call-',
          room_name: '',
          pin: '',
          no_randomness: false,
          randomize: false,
          hide_phone_number: false,
          inbound_numbers: [],
          agent_id: null,
          agent_name: 'studio-telephony-agent',
          agent_metadata: '',
          raw_json: parsed,
        };
      } else {
        payload = {
          name,
          trunk_ids: selectedTrunkIds,
          rule_type: ruleType,
          room_prefix: roomPrefix,
          room_name: roomName,
          pin,
          no_randomness: noRandomness,
          randomize: false,
          hide_phone_number: hidePhoneNumber,
          inbound_numbers: [],
          agent_id: agentId || null,
          agent_name: agentName,
          agent_metadata: agentId ? '' : agentMetadata,
        };
      }

      if (editingId) {
        await updateDispatchRule(editingId, payload);
      } else {
        await createDispatchRule(payload);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save dispatch rule');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ruleId: string) => {
    if (!confirm(`Delete dispatch rule ${ruleId}?`)) return;
    try {
      await deleteDispatchRule(ruleId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete dispatch rule');
    }
  };

  const agentNameById = new Map(agents.map((a) => [a.id, a.name]));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            SIP Dispatch Rules
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Route incoming SIP calls from inbound trunks into rooms and dispatch your telephony agents.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 hover:bg-cyan-400"
          >
            <Plus className="h-4 w-4" />
            Create Rule
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-800 bg-zinc-900/70 text-xs uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="px-4 py-3">Name / ID</th>
              <th className="px-4 py-3">Rule Type</th>
              <th className="px-4 py-3">Inbound Trunks</th>
              <th className="px-4 py-3">Dispatched Agent</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {rules.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                  <GitBranch className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                  {loading ? 'Loading dispatch rules...' : 'No dispatch rules configured yet.'}
                </td>
              </tr>
            ) : (
              rules.map((rule) => {
                const dispatched = rule.room_config?.agents?.[0];
                const resolvedAgent =
                  rule.extracted_agent_id && agentNameById.get(rule.extracted_agent_id);
                return (
                  <tr key={rule.sip_dispatch_rule_id} className="hover:bg-zinc-900/60">
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-100">
                        {rule.name || 'Unnamed Rule'}
                      </div>
                      <div className="font-mono text-xs text-zinc-500">
                        {rule.sip_dispatch_rule_id}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-300">{describeRule(rule)}</td>
                    <td className="px-4 py-3 text-xs text-zinc-400">
                      {rule.trunk_ids?.length ? (
                        rule.trunk_ids.join(', ')
                      ) : (
                        <span className="text-zinc-500">All trunks</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-300">
                      {dispatched ? (
                        <div>
                          <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-medium text-cyan-300">
                            {resolvedAgent || dispatched.agent_name}
                          </span>
                          {rule.extracted_agent_id && (
                            <div className="mt-1 font-mono text-[11px] text-zinc-500">
                              {rule.extracted_agent_id}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-500">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(rule)}
                          className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                          title="Edit rule"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rule.sip_dispatch_rule_id)}
                          className="rounded p-1.5 text-zinc-400 hover:bg-red-950/60 hover:text-red-400"
                          title="Delete rule"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h2 className="text-base font-semibold text-zinc-100">
                {editingId ? 'Edit Dispatch Rule' : 'Create Dispatch Rule'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex border-b border-zinc-800 px-5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setEditorTab('form')}
                className={`border-b-2 px-3 py-2.5 ${
                  editorTab === 'form'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Rule Details
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('json')}
                className={`border-b-2 px-3 py-2.5 ${
                  editorTab === 'json'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                JSON Editor
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4 p-5">
              {formError && (
                <div className="rounded-lg border border-red-900/60 bg-red-950/40 p-3 text-xs text-red-300">
                  {formError}
                </div>
              )}

              {editorTab === 'form' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">Rule Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Support Line -> Receptionist"
                      className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">Rule Type</label>
                      <select
                        value={ruleType}
                        onChange={(e) =>
                          setRuleType(e.target.value as 'individual' | 'callee' | 'direct')
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                      >
                        <option value="individual">Individual (1 room per caller)</option>
                        <option value="callee">Callee (1 room per dialed number)</option>
                        <option value="direct">Direct (fixed room name)</option>
                      </select>
                    </div>

                    {ruleType === 'direct' ? (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">Room Name</label>
                        <input
                          type="text"
                          value={roomName}
                          onChange={(e) => setRoomName(e.target.value)}
                          placeholder="support-lobby"
                          className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300">
                          Room Prefix
                        </label>
                        <input
                          type="text"
                          value={roomPrefix}
                          onChange={(e) => setRoomPrefix(e.target.value)}
                          placeholder="call-"
                          className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Match Inbound Trunks (leave unchecked to match all trunks)
                    </label>
                    <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900 p-2.5">
                      {trunks.length === 0 ? (
                        <div className="text-xs text-zinc-500">No inbound trunks found.</div>
                      ) : (
                        trunks.map((t) => (
                          <label
                            key={t.sip_trunk_id}
                            className="flex items-center gap-2 text-xs text-zinc-200"
                          >
                            <input
                              type="checkbox"
                              checked={selectedTrunkIds.includes(t.sip_trunk_id)}
                              onChange={() => toggleTrunk(t.sip_trunk_id)}
                              className="rounded border-zinc-700 bg-zinc-950"
                            />
                            <span>{t.name || t.sip_trunk_id}</span>
                            <span className="font-mono text-[11px] text-zinc-500">
                              ({t.numbers?.join(', ') || 'catch-all'})
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3">
                    <div className="text-xs font-semibold text-zinc-200">
                      Agent Dispatch Configuration
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-400">
                        Assign Studio Agent
                      </label>
                      <select
                        value={agentId}
                        onChange={(e) => setAgentId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                      >
                        <option value="">— No studio agent / custom metadata —</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.pipeline_mode.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-zinc-400">
                          Worker Dispatch Name
                        </label>
                        <input
                          type="text"
                          value={agentName}
                          onChange={(e) => setAgentName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-400">
                          Optional PIN
                        </label>
                        <input
                          type="text"
                          value={pin}
                          onChange={(e) => setPin(e.target.value)}
                          placeholder="Optional"
                          className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={hidePhoneNumber}
                        onChange={(e) => setHidePhoneNumber(e.target.checked)}
                        className="rounded border-zinc-700 bg-zinc-900"
                      />
                      Hide caller phone number
                    </label>
                    {ruleType === 'individual' && (
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={noRandomness}
                          onChange={(e) => setNoRandomness(e.target.checked)}
                          className="rounded border-zinc-700 bg-zinc-900"
                        />
                        No random room suffix
                      </label>
                    )}
                  </div>
                </>
              ) : (
                <textarea
                  rows={14}
                  value={rawJsonText}
                  onChange={(e) => setRawJsonText(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                />
              )}

              <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300 hover:bg-zinc-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
