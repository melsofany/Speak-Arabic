import { useQuery } from "@tanstack/react-query";
import { cn } from "../lib/format";
import { Eye, AlertTriangle, Zap, Activity, TrendingUp, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const API = import.meta.env.BASE_URL.replace(/\/$/, "") + "/api";

type MempoolEventType = "large_swap" | "new_liquidity" | "large_transfer" | "potential_sandwich";

type MempoolEvent = {
  id: string;
  type: MempoolEventType;
  txHash: string;
  from: string;
  to: string;
  valueEth: number;
  gasPrice: number;
  gasPriorityFee: number;
  protocol: string;
  description: string;
  estimatedOpportunityUsd: number;
  detectedAt: string;
  actionable: boolean;
};

type MempoolStats = {
  status: string;
  totalDetected: number;
  recentCount: number;
  pendingCount: number;
  byType: Record<string, number>;
  topOpportunityUsd: number;
};

const EVENT_META: Record<MempoolEventType, { label: string; icon: React.ElementType; color: string; bgColor: string }> = {
  large_swap: {
    label: "Large Swap",
    icon: TrendingUp,
    color: "text-orange-400",
    bgColor: "bg-orange-400/10 border-orange-400/30",
  },
  new_liquidity: {
    label: "New Liquidity",
    icon: Zap,
    color: "text-emerald-400",
    bgColor: "bg-emerald-400/10 border-emerald-400/30",
  },
  large_transfer: {
    label: "Large Transfer",
    icon: Activity,
    color: "text-blue-400",
    bgColor: "bg-blue-400/10 border-blue-400/30",
  },
  potential_sandwich: {
    label: "Sandwich Target",
    icon: AlertTriangle,
    color: "text-red-400",
    bgColor: "bg-red-400/10 border-red-400/30",
  },
};

function shortAddress(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function timeAgo(dateStr: string) {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60) return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  return `${Math.round(diff / 3600)}h ago`;
}

export default function MempoolPage() {
  const { data: stats } = useQuery<MempoolStats>({
    queryKey: ["mempool-stats"],
    queryFn: () => fetch(`${API}/mempool/stats`).then((r) => r.json()),
    refetchInterval: 3000,
  });

  const { data: events } = useQuery<MempoolEvent[]>({
    queryKey: ["mempool-events"],
    queryFn: () => fetch(`${API}/mempool/events?limit=50`).then((r) => r.json()),
    refetchInterval: 3000,
  });

  const isConnected = stats?.status === "live";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Eye className="w-5 h-5 text-primary" />
            Mempool Monitor
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Real-time Ethereum pending transactions — detect opportunities before they confirm
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <div className={cn("w-2 h-2 rounded-full", isConnected ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" : "bg-yellow-400")} />
          <span className={isConnected ? "text-emerald-400" : "text-yellow-400"}>
            {isConnected ? "Connected to Ethereum Node" : stats?.status ?? "Connecting…"}
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Total Detected" value={stats?.totalDetected ?? 0} />
        <StatCard label="Recent Events" value={stats?.recentCount ?? 0} />
        <StatCard
          label="Top Opportunity"
          value={`$${stats?.topOpportunityUsd?.toFixed(2) ?? "0.00"}`}
          highlight={!!stats?.topOpportunityUsd && stats.topOpportunityUsd > 0}
        />
        <StatCard
          label="Actionable Events"
          value={events?.filter((e) => e.actionable).length ?? 0}
          highlight
        />
      </div>

      {/* Event type breakdown */}
      {stats?.byType && Object.keys(stats.byType).length > 0 && (
        <div className="grid grid-cols-4 gap-3">
          {(Object.entries(EVENT_META) as [MempoolEventType, typeof EVENT_META[MempoolEventType]][]).map(([type, meta]) => {
            const count = stats.byType[type] ?? 0;
            const Icon = meta.icon;
            return (
              <div key={type} className={cn("border rounded-md p-3 flex items-center gap-3", meta.bgColor)}>
                <Icon className={cn("w-4 h-4 shrink-0", meta.color)} />
                <div>
                  <div className="text-xs text-muted-foreground">{meta.label}</div>
                  <div className={cn("font-mono font-semibold", meta.color)}>{count}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Events feed */}
      <div className="rounded-md border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <span className="text-sm font-medium">Live Event Feed</span>
          <span className="text-xs text-muted-foreground">
            Auto-refreshes every 3s
          </span>
        </div>
        {!events || events.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <Eye className="w-8 h-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm">
              {isConnected
                ? "Monitoring mempool... events will appear here"
                : "Connecting to Ethereum node…"}
            </p>
            <p className="text-xs mt-1">
              Large swaps (&gt;$50k), new liquidity, and sandwich targets will be highlighted
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {events.map((ev) => {
              const meta = EVENT_META[ev.type];
              const Icon = meta.icon;
              return (
                <div
                  key={ev.id}
                  className={cn(
                    "p-3 flex items-start gap-3 hover:bg-muted/10 transition-colors",
                    ev.actionable && "bg-emerald-500/5",
                  )}
                >
                  <div className={cn("mt-0.5 p-1.5 rounded-md border shrink-0", meta.bgColor)}>
                    <Icon className={cn("w-3 h-3", meta.color)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className={cn("text-xs", meta.bgColor, meta.color)}>
                        {meta.label}
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">{ev.protocol}</span>
                      {ev.actionable && (
                        <Badge variant="outline" className="text-xs text-emerald-400 border-emerald-400/30 bg-emerald-400/10">
                          ACTIONABLE
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground ml-auto shrink-0">
                        {timeAgo(ev.detectedAt)}
                      </span>
                    </div>
                    <p className="text-xs text-foreground mt-1">{ev.description}</p>
                    <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground font-mono">
                      <span>From: {shortAddress(ev.from)}</span>
                      <span>{ev.valueEth.toFixed(4)} ETH</span>
                      <span>{ev.gasPrice.toFixed(1)} gwei</span>
                      {ev.estimatedOpportunityUsd > 0 && (
                        <span className="text-emerald-400">
                          ~${ev.estimatedOpportunityUsd.toFixed(2)} opp.
                        </span>
                      )}
                      <a
                        href={`https://etherscan.io/tx/${ev.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        Etherscan ↗
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="border border-border/50 rounded-md p-4 bg-card/50 text-xs text-muted-foreground space-y-1">
        <p className="font-medium text-foreground flex items-center gap-1">
          <Shield className="w-3 h-3" /> MEV Strategy Reference
        </p>
        <p>Large Swap detected → opportunity to front-run or back-run the price impact.</p>
        <p>New Liquidity → potential sniper opportunity (buy immediately after liquidity goes live).</p>
        <p>Sandwich Target → identifies transactions susceptible to sandwich attacks.</p>
        <p className="text-yellow-400">
          Note: Execution requires Flashbots bundle submission. API keys + Ethereum wallet required.
        </p>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string | number;
  highlight?: boolean;
}) {
  return (
    <div className="border border-border rounded-md p-3 bg-card">
      <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">{label}</div>
      <div className={cn("text-lg font-mono font-semibold", highlight ? "text-emerald-400" : "text-foreground")}>
        {value}
      </div>
    </div>
  );
}
