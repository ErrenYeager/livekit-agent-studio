import {
  Activity,
  Bot,
  FileText,
  GitBranch,
  PhoneIncoming,
  Radio,
} from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'trunks'
  | 'dispatch'
  | 'agents'
  | 'knowledge'
  | 'calls';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  isHealthy: boolean | null;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Activity; badge?: string }[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'trunks', label: 'Inbound Trunks', icon: PhoneIncoming, badge: 'P3' },
  { id: 'dispatch', label: 'Dispatch Rules', icon: GitBranch, badge: 'P3' },
  { id: 'agents', label: 'Telephony Agents', icon: Bot, badge: 'P4' },
  { id: 'knowledge', label: 'RAG Knowledge', icon: FileText, badge: 'P4' },
  { id: 'calls', label: 'Active Calls', icon: Radio, badge: 'P6' },
];

export function Sidebar({ activeTab, onSelect, isHealthy }: SidebarProps) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2.5 border-b border-zinc-800 px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
          <Radio className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight text-zinc-100">
            LiveKit Studio
          </div>
          <div className="text-xs text-zinc-500">Self-Hosted Telephony</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.badge && (
                <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 border border-zinc-800">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-zinc-800 p-4">
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span
            className={`h-2 w-2 rounded-full ${
              isHealthy === null
                ? 'bg-zinc-500'
                : isHealthy
                ? 'bg-emerald-400'
                : 'bg-amber-400'
            }`}
          />
          <span>
            {isHealthy === null
              ? 'Checking connection...'
              : isHealthy
              ? 'LiveKit Connected'
              : 'Degraded / Check Status'}
          </span>
        </div>
      </div>
    </aside>
  );
}
