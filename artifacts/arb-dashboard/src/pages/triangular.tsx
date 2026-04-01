import { useQuery } from "@tanstack/react-query";
import { cn } from "../lib/format";
import { ArrowRight, Zap, Triangle, Wifi, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "../lib/i18n";

const API = import.meta.env.BASE_URL.replace(/\/$/, "") + "/api";

type TriOpp = {
  id: string;
  exchange: string;
  loopPath: string;
  leg1Pair: string;
  leg2Pair: string;
  leg3Pair: string;
  grossProfitPercent: number;
  netProfitPercent: number;
  feePercent: number;
  estimatedProfitUsd: number;
  tradeSize: number;
  riskLevel: "low" | "medium" | "high";
  expiresInSeconds: number;
};

type WsStatus = {
  exchange: string;
  status: string;
  symbolCount: number;
  lastUpdateMs: number;
  avgLatencyMs: number;
};

type Summary = {
  total: number;
  profitable: number;
  avgNetProfit: number;
  wsStatus: WsStatus[];
};

function riskColor(r: string) {
  if (r === "low") return "text-emerald-400 border-emerald-400/40 bg-emerald-400/10";
  if (r === "medium") return "text-yellow-400 border-yellow-400/40 bg-yellow-400/10";
  return "text-red-400 border-red-400/40 bg-red-400/10";
}

function profitColor(v: number) {
  return v > 0 ? "text-emerald-400" : "text-red-400";
}

function exchangeColor(ex: string) {
  const map: Record<string, string> = {
    okx: "text-blue-400",
    kucoin: "text-cyan-400",
    bybit: "text-orange-400",
    mexc: "text-purple-400",
    huobi: "text-rose-400",
    gateio: "text-green-400",
  };
  return map[ex] ?? "text-muted-foreground";
}

export default function TriangularPage() {
  const { t } = useI18n();

  const { data: opps, isLoading } = useQuery<TriOpp[]>({
    queryKey: ["triangular-scan"],
    queryFn: () => fetch(`${API}/triangular/scan`).then((r) => r.json()),
    refetchInterval: 5000,
  });

  const { data: summary } = useQuery<Summary>({
    queryKey: ["triangular-summary"],
    queryFn: () => fetch(`${API}/triangular/summary`).then((r) => r.json()),
    refetchInterval: 5000,
  });

  const profitable = opps?.filter((o) => o.netProfitPercent > 0) ?? [];

  return (
    <div className="p-3 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg md:text-xl font-semibold flex items-center gap-2">
            <Triangle className="w-5 h-5 text-primary" />
            {t("triangularTitle")}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">{t("triangularSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
          </span>
          {t("realtimeWs")}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <StatCard label={t("totalLoops")} value={opps?.length ?? 0} />
        <StatCard label={t("profitableLoops")} value={profitable.length} highlight />
        <StatCard
          label={t("bestNetProfit")}
          value={`${opps?.[0]?.netProfitPercent?.toFixed(4) ?? "0.0000"}%`}
          highlight={profitable.length > 0}
        />
        <StatCard
          label={t("bestUsdProfit")}
          value={`$${opps?.[0]?.estimatedProfitUsd?.toFixed(2) ?? "0.00"}`}
          highlight={profitable.length > 0}
        />
      </div>

      {/* WS Status row */}
      {summary?.wsStatus && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          {summary.wsStatus.map((ws) => (
            <div key={ws.exchange} className="border border-border rounded-md p-2 bg-card text-xs">
              <div className="flex items-center gap-1 mb-1">
                {ws.status === "live" ? (
                  <Wifi className="w-3 h-3 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3 h-3 text-red-400" />
                )}
                <span className={cn("font-medium capitalize", exchangeColor(ws.exchange))}>
                  {ws.exchange}
                </span>
              </div>
              <div className="text-muted-foreground">
                {ws.symbolCount} {t("syms")}
              </div>
              {ws.status === "live" && (
                <div className="text-emerald-400">{ws.avgLatencyMs}ms</div>
              )}
              {ws.status !== "live" && (
                <div className="text-yellow-400 capitalize">{ws.status}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Table – desktop */}
      <div className="hidden md:block rounded-md border border-border bg-card overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground bg-muted/30">
              <th className="p-3 font-medium">{t("colExchange")}</th>
              <th className="p-3 font-medium">{t("colLoopPath")}</th>
              <th className="p-3 font-medium">{t("colLegs")}</th>
              <th className="p-3 font-medium text-end">{t("colGross")}</th>
              <th className="p-3 font-medium text-end">{t("colFees")}</th>
              <th className="p-3 font-medium text-end">{t("colNetProfit")}</th>
              <th className="p-3 font-medium text-end">{t("colEstUsd")}</th>
              <th className="p-3 font-medium">{t("colRisk")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50 text-sm">
            {isLoading && !opps ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Zap className="w-4 h-4 animate-pulse text-primary" />
                    {t("scanningTriangular")}
                  </div>
                </td>
              </tr>
            ) : opps?.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-muted-foreground">{t("wsWarmingUp")}</td>
              </tr>
            ) : (
              opps?.slice(0, 50).map((opp) => (
                <tr
                  key={opp.id}
                  className={cn("hover:bg-muted/20 transition-colors", opp.netProfitPercent > 0 && "bg-emerald-500/5")}
                >
                  <td className="p-3">
                    <span className={cn("font-mono font-medium uppercase text-xs", exchangeColor(opp.exchange))}>
                      {opp.exchange}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground flex-wrap">
                      {opp.loopPath.split(" → ").map((step, i, arr) => (
                        <span key={i} className="flex items-center gap-1">
                          <span className={i === 0 || i === arr.length - 1 ? "text-foreground font-medium" : ""}>{step}</span>
                          {i < arr.length - 1 && <ArrowRight className="w-3 h-3 shrink-0 text-muted-foreground/50" />}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="p-3 text-xs text-muted-foreground font-mono">
                    {opp.leg1Pair} / {opp.leg2Pair} / {opp.leg3Pair}
                  </td>
                  <td className="p-3 text-end font-mono text-xs text-muted-foreground">{opp.grossProfitPercent.toFixed(4)}%</td>
                  <td className="p-3 text-end font-mono text-xs text-red-400">-{opp.feePercent.toFixed(3)}%</td>
                  <td className="p-3 text-end">
                    <span className={cn("font-mono font-semibold", profitColor(opp.netProfitPercent))}>
                      {opp.netProfitPercent > 0 ? "+" : ""}{opp.netProfitPercent.toFixed(4)}%
                    </span>
                  </td>
                  <td className="p-3 text-end">
                    <span className={cn("font-mono text-xs", profitColor(opp.estimatedProfitUsd))}>
                      {opp.estimatedProfitUsd > 0 ? "+" : ""}${opp.estimatedProfitUsd.toFixed(2)}
                    </span>
                  </td>
                  <td className="p-3">
                    <Badge variant="outline" className={cn("text-xs", riskColor(opp.riskLevel))}>
                      {opp.riskLevel.toUpperCase()}
                    </Badge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Cards – mobile */}
      <div className="md:hidden space-y-3">
        {isLoading && !opps ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="border border-border bg-card rounded-lg h-24 animate-pulse" />
          ))
        ) : opps?.length === 0 ? (
          <div className="text-center text-muted-foreground py-10">{t("wsWarmingUp")}</div>
        ) : (
          opps?.slice(0, 30).map((opp) => (
            <div
              key={opp.id}
              className={cn(
                "border border-border bg-card rounded-lg p-3 space-y-2",
                opp.netProfitPercent > 0 && "border-emerald-500/30 bg-emerald-500/5",
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cn("font-mono font-bold uppercase text-sm", exchangeColor(opp.exchange))}>
                  {opp.exchange}
                </span>
                <Badge variant="outline" className={cn("text-[10px]", riskColor(opp.riskLevel))}>
                  {opp.riskLevel.toUpperCase()}
                </Badge>
              </div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground flex-wrap">
                {opp.loopPath.split(" → ").map((step, i, arr) => (
                  <span key={i} className="flex items-center gap-1">
                    <span className={i === 0 || i === arr.length - 1 ? "text-foreground font-medium" : ""}>{step}</span>
                    {i < arr.length - 1 && <ArrowRight className="w-3 h-3 shrink-0 opacity-40" />}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-border/50 text-xs font-mono">
                <div>
                  <div className="text-muted-foreground mb-0.5">{t("colNetProfit")}</div>
                  <div className={cn("font-semibold", profitColor(opp.netProfitPercent))}>
                    {opp.netProfitPercent > 0 ? "+" : ""}{opp.netProfitPercent.toFixed(4)}%
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">{t("colEstUsd")}</div>
                  <div className={cn(profitColor(opp.estimatedProfitUsd))}>
                    {opp.estimatedProfitUsd > 0 ? "+" : ""}${opp.estimatedProfitUsd.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">{t("colFees")}</div>
                  <div className="text-red-400">-{opp.feePercent.toFixed(3)}%</div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Info box */}
      <div className="border border-border/50 rounded-md p-4 bg-card/50 text-xs text-muted-foreground space-y-1">
        <p className="font-medium text-foreground">{t("howTriangularWorks")}</p>
        <p>{t("triExplain1")}</p>
        <p>{t("triExplain2")}</p>
        <p>{t("triExplain3")}</p>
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
