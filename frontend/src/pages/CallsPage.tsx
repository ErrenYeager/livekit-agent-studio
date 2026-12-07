import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, PhoneOff, Radio, RefreshCw } from 'lucide-react';
import {
  fetchActiveCalls,
  fetchAgents,
  fetchCallLogs,
  hangupActiveCall,
  type ActiveCallRoom,
  type Agent,
  type CallLogEntry,
} from '../api/client';

export function CallsPage() {
  const [activeRooms, setActiveRooms] = useState<ActiveCallRoom[]>([]);
  const [logs, setLogs] = useState<CallLogEntry[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [activeData, logsData, agentsData] = await Promise.all([
        fetchActiveCalls(),
        fetchCallLogs(50, selectedAgentId || undefined).catch(() => [] as CallLogEntry[]),
        fetchAgents().catch(() => [] as Agent[]),
      ]);
      setActiveRooms(activeData);
      setLogs(logsData);
      setAgents(agentsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calls');
    } finally {
      setLoading(false);
    }
  }, [selectedAgentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleHangup = async (roomName: string) => {
    if (!confirm(`End active room "${roomName}" and disconnect all participants?`)) return;
    try {
      await hangupActiveCall(roomName);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to hang up call');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Active Calls & Logs
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Monitor live SIP & WebRTC rooms on LiveKit and inspect completed call transcripts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Active Rooms */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
          <Radio className="h-4 w-4 text-emerald-400" />
          Active Rooms ({activeRooms.length})
        </div>

        {activeRooms.length === 0 ? (
          <div className="py-6 text-center text-sm text-zinc-500">
            No active calls or rooms right now.
          </div>
        ) : (
          <div className="space-y-3">
            {activeRooms.map((room) => (
              <div
                key={room.sid || room.name}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div className="space-y-1">
                  <div className="font-mono text-sm font-medium text-zinc-100">{room.name}</div>
                  <div className="flex flex-wrap gap-2 text-xs text-zinc-400">
                    {room.participants.map((p) => (
                      <span
                        key={p.sid}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5"
                      >
                        {p.caller_number
                          ? `SIP ${p.caller_number}`
                          : p.name || p.identity}{' '}
                        <span className="text-zinc-500">({p.kind})</span>
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleHangup(room.name)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/60 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-950/60"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  End Call
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Historical Call Logs */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
          <span className="text-sm font-semibold text-zinc-200">
            Recent Call Logs ({logs.length})
          </span>
          <select
            value={selectedAgentId}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            aria-label="Filter by agent"
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">All Agents</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-800 bg-zinc-900/70 text-xs uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="px-4 py-3">Room</th>
              <th className="px-4 py-3">Agent</th>
              <th className="px-4 py-3">Caller / Called</th>
              <th className="px-4 py-3">Started</th>
              <th className="px-4 py-3">Turns</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                  No completed call logs recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => {
                const expanded = expandedLogId === log.id;
                return (
                  <Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedLogId(expanded ? null : log.id)}
                      className="cursor-pointer hover:bg-zinc-900/60"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-zinc-200">
                        <span className="inline-flex items-center gap-1.5">
                          {expanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                          )}
                          {log.room_name}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300">
                        {log.agent_name || (log.agent_id ? log.agent_id.slice(0, 8) : 'Unknown')}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300">
                        {log.caller_number || 'WebRTC'}{' '}
                        {log.called_number ? `→ ${log.called_number}` : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400">
                        {new Date(log.started_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300">
                        <span className="inline-flex items-center gap-2">
                          <span>{log.transcript?.length ?? 0}</span>
                          {(log.transfer_events?.length ?? 0) > 0 && (
                            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                              Transferred ({log.transfer_events?.length})
                            </span>
                          )}
                        </span>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-zinc-950/70">
                        <td colSpan={5} className="px-6 py-4 space-y-3">
                          {(log.transfer_events?.length ?? 0) > 0 && (
                            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 space-y-1.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                                Call Transfers
                              </div>
                              {log.transfer_events?.map((ev, idx) => (
                                <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                      ev.status === 'failed'
                                        ? 'bg-red-500/15 text-red-300'
                                        : ev.status === 'simulated'
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : 'bg-emerald-500/15 text-emerald-300'
                                    }`}
                                  >
                                    {ev.status}
                                  </span>
                                  <span className="font-medium text-zinc-200">{ev.rule_name}</span>
                                  <span className="font-mono text-zinc-400">
                                    → {ev.destination_type}: {ev.destination}
                                  </span>
                                  {ev.reason && (
                                    <span className="text-zinc-400">({ev.reason})</span>
                                  )}
                                  {ev.detail && (
                                    <span className="text-zinc-500">— {ev.detail}</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {log.transcript?.length ? (
                            <div className="space-y-2 text-xs">
                              {log.transcript.map((turn, idx) => (
                                <div key={idx} className="flex gap-2">
                                  <span className="w-20 shrink-0 font-semibold uppercase text-cyan-400">
                                    {turn.role}:
                                  </span>
                                  <span className="text-zinc-200">{turn.text}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-xs text-zinc-500">No transcript captured.</div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
