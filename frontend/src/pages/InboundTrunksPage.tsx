import { useCallback, useEffect, useState } from 'react';
import { Pencil, PhoneIncoming, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  createInboundTrunk,
  deleteInboundTrunk,
  fetchInboundTrunks,
  updateInboundTrunk,
  type InboundTrunk,
  type InboundTrunkPayload,
} from '../api/client';

function splitCsv(val: string): string[] {
  return val
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function InboundTrunksPage() {
  const [trunks, setTrunks] = useState<InboundTrunk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<'form' | 'json'>('form');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [numbersText, setNumbersText] = useState('');
  const [allowedNumbersText, setAllowedNumbersText] = useState('');
  const [allowedAddressesText, setAllowedAddressesText] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [krispEnabled, setKrispEnabled] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');

  const loadTrunks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTrunks(await fetchInboundTrunks());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inbound trunks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrunks();
  }, [loadTrunks]);

  const openCreate = () => {
    setEditingId(null);
    setEditorTab('form');
    setFormError(null);
    setName('');
    setNumbersText('');
    setAllowedNumbersText('');
    setAllowedAddressesText('');
    setAuthUsername('');
    setAuthPassword('');
    setKrispEnabled(false);
    setRawJsonText(
      JSON.stringify(
        {
          name: 'My Inbound Trunk',
          numbers: ['+15105550100'],
          allowed_numbers: [],
          allowed_addresses: [],
          krisp_enabled: false,
        },
        null,
        2,
      ),
    );
    setModalOpen(true);
  };

  const openEdit = (trunk: InboundTrunk) => {
    setEditingId(trunk.sip_trunk_id);
    setEditorTab('form');
    setFormError(null);
    setName(trunk.name ?? '');
    setNumbersText((trunk.numbers ?? []).join(', '));
    setAllowedNumbersText((trunk.allowed_numbers ?? []).join(', '));
    setAllowedAddressesText((trunk.allowed_addresses ?? []).join(', '));
    setAuthUsername(trunk.auth_username ?? '');
    setAuthPassword('');
    setKrispEnabled(Boolean(trunk.krisp_enabled));
    setRawJsonText(JSON.stringify(trunk, null, 2));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      let payload: InboundTrunkPayload;
      if (editorTab === 'json') {
        const parsed = JSON.parse(rawJsonText) as Record<string, unknown>;
        payload = {
          name: '',
          numbers: [],
          allowed_numbers: [],
          allowed_addresses: [],
          auth_username: '',
          auth_password: '',
          krisp_enabled: false,
          raw_json: parsed,
        };
      } else {
        payload = {
          name,
          numbers: splitCsv(numbersText),
          allowed_numbers: splitCsv(allowedNumbersText),
          allowed_addresses: splitCsv(allowedAddressesText),
          auth_username: authUsername,
          auth_password: authPassword,
          krisp_enabled: krispEnabled,
        };
      }

      if (editingId) {
        await updateInboundTrunk(editingId, payload);
      } else {
        await createInboundTrunk(payload);
      }
      setModalOpen(false);
      await loadTrunks();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save trunk');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (trunkId: string) => {
    if (!confirm(`Delete inbound trunk ${trunkId}?`)) return;
    try {
      await deleteInboundTrunk(trunkId);
      await loadTrunks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete trunk');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            SIP Inbound Trunks
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure phone numbers, IP allowlists, and SIP auth for incoming calls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTrunks()}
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
            Create Trunk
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
              <th className="px-4 py-3">Numbers</th>
              <th className="px-4 py-3">Allowed Callers / IPs</th>
              <th className="px-4 py-3">Auth</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {trunks.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                  <PhoneIncoming className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                  {loading ? 'Loading inbound trunks...' : 'No inbound trunks configured yet.'}
                </td>
              </tr>
            ) : (
              trunks.map((trunk) => (
                <tr key={trunk.sip_trunk_id} className="hover:bg-zinc-900/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-100">
                      {trunk.name || 'Unnamed Trunk'}
                    </div>
                    <div className="font-mono text-xs text-zinc-500">{trunk.sip_trunk_id}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-300">
                    {trunk.numbers?.length ? (
                      trunk.numbers.join(', ')
                    ) : (
                      <span className="text-zinc-500">Any (catch-all)</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-400">
                    <div>
                      Callers:{' '}
                      {trunk.allowed_numbers?.length ? trunk.allowed_numbers.join(', ') : 'Any'}
                    </div>
                    <div>
                      IPs:{' '}
                      {trunk.allowed_addresses?.length ? trunk.allowed_addresses.join(', ') : 'Any'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-300">
                    {trunk.auth_username ? `User: ${trunk.auth_username}` : 'None'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(trunk)}
                        className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                        title="Edit trunk"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(trunk.sip_trunk_id)}
                        className="rounded p-1.5 text-zinc-400 hover:bg-red-950/60 hover:text-red-400"
                        title="Delete trunk"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-950 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h2 className="text-base font-semibold text-zinc-100">
                {editingId ? 'Edit Inbound Trunk' : 'Create Inbound Trunk'}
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
                Trunk Details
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
                    <label className="block text-xs font-medium text-zinc-300">Trunk Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Local PBX / Twilio Inbound"
                      className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Phone Numbers (comma-separated E.164 or SIP usernames)
                    </label>
                    <input
                      type="text"
                      value={numbersText}
                      onChange={(e) => setNumbersText(e.target.value)}
                      placeholder="+15105550100, support"
                      className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Leave empty for catch-all (requires SIP auth or Allowed Addresses).
                    </p>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Allowed Caller Numbers
                      </label>
                      <input
                        type="text"
                        value={allowedNumbersText}
                        onChange={(e) => setAllowedNumbersText(e.target.value)}
                        placeholder="+13105550100"
                        className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        Allowed IP / CIDRs
                      </label>
                      <input
                        type="text"
                        value={allowedAddressesText}
                        onChange={(e) => setAllowedAddressesText(e.target.value)}
                        placeholder="192.168.1.0/24"
                        className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        SIP Auth Username (optional)
                      </label>
                      <input
                        type="text"
                        value={authUsername}
                        onChange={(e) => setAuthUsername(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300">
                        SIP Auth Password (optional)
                      </label>
                      <input
                        type="password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder={editingId ? 'Leave blank or re-enter' : ''}
                        className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={krispEnabled}
                      onChange={(e) => setKrispEnabled(e.target.checked)}
                      className="rounded border-zinc-700 bg-zinc-900"
                    />
                    Enable Krisp Noise Cancellation (if licensed/supported)
                  </label>
                </>
              ) : (
                <div>
                  <textarea
                    rows={12}
                    value={rawJsonText}
                    onChange={(e) => setRawJsonText(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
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
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Trunk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
