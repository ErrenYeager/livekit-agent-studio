import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Search, Trash2, Upload } from 'lucide-react';
import {
  deleteDocument,
  fetchAgents,
  fetchAllDocuments,
  queryAgentRag,
  updateDocumentAgents,
  uploadDocument,
  type Agent,
  type KnowledgeDocument,
  type RagChunkResult,
} from '../api/client';

interface KnowledgeBasePageProps {
  initialAgentId?: string | null;
}

export function KnowledgeBasePage({ initialAgentId }: KnowledgeBasePageProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [filterAgentId, setFilterAgentId] = useState<string>(initialAgentId ?? '');
  const [testAgentId, setTestAgentId] = useState<string>(initialAgentId ?? '');
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingDocId, setSavingDocId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<RagChunkResult[]>([]);

  useEffect(() => {
    if (initialAgentId) {
      setFilterAgentId(initialAgentId);
      setTestAgentId(initialAgentId);
    }
  }, [initialAgentId]);

  const loadData = useCallback(async () => {
    try {
      const [agentList, docList] = await Promise.all([fetchAgents(), fetchAllDocuments()]);
      setAgents(agentList);
      setDocs(docList);
      setTestAgentId((prev) => prev || initialAgentId || agentList[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load knowledge base');
    } finally {
      setLoading(false);
    }
  }, [initialAgentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredDocs = useMemo(() => {
    if (!filterAgentId) return docs;
    return docs.filter((d) => d.agent_ids.includes(filterAgentId));
  }, [docs, filterAgentId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const initialAssignments = filterAgentId ? [filterAgentId] : [];
      const created = await uploadDocument(file, initialAssignments);
      setDocs((prev) => [created, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleToggleAgent = async (doc: KnowledgeDocument, agentId: string) => {
    const isAssigned = doc.agent_ids.includes(agentId);
    const nextAgentIds = isAssigned
      ? doc.agent_ids.filter((id) => id !== agentId)
      : [...doc.agent_ids, agentId];

    setSavingDocId(doc.id);
    setError(null);
    try {
      const updated = await updateDocumentAgents(doc.id, nextAgentIds);
      setDocs((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update agent assignment');
    } finally {
      setSavingDocId(null);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!confirm('Delete this document and its vector chunks from all agents?')) return;
    setError(null);
    try {
      await deleteDocument(docId);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testAgentId || !query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      setResults(await queryAgentRag(testAgentId, query.trim(), 4));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            RAG Knowledge Base
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Upload PDF, DOCX, TXT, or Markdown files and assign them to specific agents.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={filterAgentId}
            onChange={(e) => setFilterAgentId(e.target.value)}
            disabled={loading}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
          >
            <option value="">All Agents</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <label
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 hover:bg-cyan-400 ${
              uploading ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Indexing...' : 'Upload Document'}
            <input
              type="file"
              accept=".pdf,.txt,.md,.csv,.json,.docx"
              onChange={(e) => void handleUpload(e)}
              className="hidden"
            />
          </label>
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
              <th className="px-4 py-3">Filename</th>
              <th className="px-4 py-3">Assigned Agents</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Chunks</th>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {filteredDocs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                  <FileText className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                  {filterAgentId
                    ? 'No documents assigned to this agent yet.'
                    : 'No documents uploaded yet.'}
                </td>
              </tr>
            ) : (
              filteredDocs.map((d) => (
                <tr key={d.id} className="hover:bg-zinc-900/60">
                  <td className="px-4 py-3 font-medium text-zinc-100">{d.filename}</td>
                  <td className="px-4 py-3">
                    {agents.length === 0 ? (
                      <span className="text-xs text-zinc-500">No agents</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {agents.map((a) => {
                          const assigned = d.agent_ids.includes(a.id);
                          return (
                            <button
                              key={a.id}
                              type="button"
                              disabled={savingDocId === d.id}
                              onClick={() => void handleToggleAgent(d, a.id)}
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                                assigned
                                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                                  : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                              }`}
                            >
                              {a.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        d.status === 'ready'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : d.status === 'failed'
                          ? 'bg-red-500/15 text-red-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {d.status}
                    </span>
                    {d.error_message && (
                      <div className="mt-1 text-[11px] text-red-400">{d.error_message}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-300">{d.chunk_count}</td>
                  <td className="px-4 py-3 text-xs text-zinc-400">
                    {(d.file_size / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(d.id)}
                      className="rounded p-1.5 text-zinc-400 hover:bg-red-950/60 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Retrieval Tester */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-zinc-200">Test RAG Retrieval</div>
          <select
            value={testAgentId}
            onChange={(e) => setTestAgentId(e.target.value)}
            disabled={loading || agents.length === 0}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
          >
            {agents.length === 0 ? (
              <option value="">No agents available</option>
            ) : (
              agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Query as: {a.name}
                </option>
              ))
            )}
          </select>
        </div>
        <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a question to preview matching chunks from pgvector..."
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!testAgentId || searching}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {searching ? 'Searching...' : 'Query'}
          </button>
        </form>

        {results.length > 0 && (
          <div className="space-y-2">
            {results.map((r, i) => (
              <div
                key={`${r.document_id}-${r.chunk_index}-${i}`}
                className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs"
              >
                <div className="flex items-center justify-between text-zinc-400">
                  <span>
                    {r.filename} (chunk #{r.chunk_index})
                  </span>
                  <span className="font-mono text-cyan-300">score: {r.score}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-zinc-200">{r.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
