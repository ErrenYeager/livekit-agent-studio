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

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return res.json() as Promise<HealthResponse>;
}
