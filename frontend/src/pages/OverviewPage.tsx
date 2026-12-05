import { CheckCircle2, Cpu, Database, PhoneCall, RefreshCw, Server, XCircle } from 'lucide-react';
import type { CatalogProvider, HealthResponse, ModelCatalog } from '../api/client';

interface OverviewPageProps {
  health: HealthResponse | null;
  catalog: ModelCatalog | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function CatalogSection({ title, providers }: { title: string; providers: CatalogProvider[] }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{title}</div>
      <div className="mt-3 space-y-2">
        {providers.map((p) => (
          <div key={p.provider} className="flex items-center justify-between text-xs">
            <span className="text-zinc-200">{p.label}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${
                p.configured
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {p.configured ? 'Configured' : 'Key missing'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewPage({
  health,
  catalog,
  loading,
  error,
  onRefresh,
}: OverviewPageProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Infrastructure Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Connectivity status for your local LiveKit Server, SIP bridge, RAG vector store, and model providers.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300">
          Backend unreachable: {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {/* LiveKit Server Card */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <Server className="h-4 w-4 text-cyan-400" />
              LiveKit Server
            </span>
            {health?.livekit.server.status === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 text-red-400" />
            )}
          </div>
          <div className="mt-3 text-lg font-semibold text-zinc-100">
            {health?.livekit.server.status === 'ok' ? 'Connected' : 'Disconnected'}
          </div>
          <div className="mt-1 truncate text-xs text-zinc-400">
            {health?.livekit.url ?? '—'}
          </div>
          <div className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
            Active rooms:{' '}
            <span className="font-medium text-zinc-200">
              {health?.livekit.server.active_rooms ?? 0}
            </span>
          </div>
          {health?.livekit.server.error && (
            <p className="mt-2 text-xs text-red-400">{health.livekit.server.error}</p>
          )}
        </div>

        {/* LiveKit SIP Card */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <PhoneCall className="h-4 w-4 text-cyan-400" />
              LiveKit SIP Service
            </span>
            {health?.livekit.sip.status === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 text-red-400" />
            )}
          </div>
          <div className="mt-3 text-lg font-semibold text-zinc-100">
            {health?.livekit.sip.status === 'ok' ? 'Ready' : 'Unavailable'}
          </div>
          <div className="mt-1 text-xs text-zinc-400">
            Inbound trunks & dispatch rules API
          </div>
          <div className="mt-4 flex gap-4 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
            <span>
              Trunks:{' '}
              <strong className="text-zinc-200">
                {health?.livekit.sip.inbound_trunks ?? 0}
              </strong>
            </span>
            <span>
              Rules:{' '}
              <strong className="text-zinc-200">
                {health?.livekit.sip.dispatch_rules ?? 0}
              </strong>
            </span>
          </div>
          {health?.livekit.sip.error && (
            <p className="mt-2 text-xs text-red-400">{health.livekit.sip.error}</p>
          )}
        </div>

        {/* Postgres + pgvector Card */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <Database className="h-4 w-4 text-cyan-400" />
              PostgreSQL + pgvector
            </span>
            {health?.database.status === 'ok' && health?.database.pgvector ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 text-amber-400" />
            )}
          </div>
          <div className="mt-3 text-lg font-semibold text-zinc-100">
            {health?.database.status === 'ok' ? 'Connected' : 'Unreachable'}
          </div>
          <div className="mt-1 text-xs text-zinc-400">
            pgvector extension:{' '}
            <span className="text-zinc-200">
              {health?.database.pgvector ? 'enabled' : 'not detected'}
            </span>
          </div>
          <div className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
            Stores agents, call logs & RAG chunks
          </div>
          {health?.database.error && (
            <p className="mt-2 break-all text-xs text-amber-400">{health.database.error}</p>
          )}
        </div>
      </div>

      {/* Model Catalog Readiness */}
      {catalog && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
            <Cpu className="h-4 w-4 text-cyan-400" />
            Model Providers (Pipeline & STS)
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <CatalogSection title="STT" providers={catalog.stt} />
            <CatalogSection title="LLM" providers={catalog.llm} />
            <CatalogSection title="TTS" providers={catalog.tts} />
            <CatalogSection title="STS (Realtime)" providers={catalog.sts} />
          </div>
        </div>
      )}
    </div>
  );
}
