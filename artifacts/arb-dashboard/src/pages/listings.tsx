import { useQuery } from "@tanstack/react-query";
import { cn } from "../lib/format";
import { Crosshair, Clock, Zap, Globe, CheckCircle, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "../lib/i18n";

const API = import.meta.env.BASE_URL.replace(/\/$/, "") + "/api";

type ListingSource = "OKX" | "KuCoin" | "MEXC" | "Bybit" | "Gate.io" | "Uniswap V2" | "Uniswap V3";

type NewListing = {
  id: string;
  source: ListingSource;
  symbol: string;
  baseCurrency: string;
  quoteCurrency: string;
  listingTime: string | null;
  announcedAt: string;
  minutesUntilListing: number | null;
  pairAddress?: string;
  status: string;
  sniperReady: boolean;
  notes: string;
};

type ListingStats = {
  totalFound: number;
  recentCount: number;
  sniperReadyCount: number;
  upcomingCount: number;
  bySource: Record<string, number>;
  latestListing: NewListing | null;
};

const SOURCE_COLORS: Record<string, string> = {
  OKX: "text-blue-400 border-blue-400/30 bg-blue-400/10",
  KuCoin: "text-cyan-400 border-cyan-400/30 bg-cyan-400/10",
  MEXC: "text-purple-400 border-purple-400/30 bg-purple-400/10",
  Bybit: "text-orange-400 border-orange-400/30 bg-orange-400/10",
  "Gate.io": "text-green-400 border-green-400/30 bg-green-400/10",
  "Uniswap V2": "text-pink-400 border-pink-400/30 bg-pink-400/10",
  "Uniswap V3": "text-fuchsia-400 border-fuchsia-400/30 bg-fuchsia-400/10",
};

function timeAgo(dateStr: string, lang: string) {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (lang === "ar") {
    if (diff < 60) return `منذ ${Math.round(diff)} ث`;
    if (diff < 3600) return `منذ ${Math.round(diff / 60)} د`;
    return `منذ ${Math.round(diff / 3600)} س`;
  }
  if (diff < 60) return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  return `${Math.round(diff / 3600)}h ago`;
}

function formatCountdown(minutes: number | null, lang: string) {
  if (minutes === null) return lang === "ar" ? "غير معروف" : "Unknown";
  if (minutes <= 0) return lang === "ar" ? "الآن" : "NOW";
  if (minutes < 60) return `${minutes}${lang === "ar" ? "د" : "m"}`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return lang === "ar" ? `${h}س ${m}د` : `${h}h ${m}m`;
}

export default function ListingsPage() {
  const { t, lang } = useI18n();

  const { data: stats } = useQuery<ListingStats>({
    queryKey: ["listing-stats"],
    queryFn: () => fetch(`${API}/listings/stats`).then((r) => r.json()),
    refetchInterval: 15000,
  });

  const { data: listings } = useQuery<NewListing[]>({
    queryKey: ["listings"],
    queryFn: () => fetch(`${API}/listings?limit=50`).then((r) => r.json()),
    refetchInterval: 10000,
  });

  const getStatusMeta = (status: string): { label: string; color: string } => {
    const map: Record<string, { label: string; color: string }> = {
      announced: { label: t("statusAnnounced"), color: "text-blue-400" },
      pre_listing: { label: t("statusPreListing"), color: "text-yellow-400" },
      just_listed: { label: t("statusJustListed"), color: "text-emerald-400" },
      trading: { label: t("statusTrading"), color: "text-emerald-400" },
    };
    return map[status] ?? { label: status, color: "text-muted-foreground" };
  };

  const sniperReady = listings?.filter((l) => l.sniperReady) ?? [];
  const upcoming = listings?.filter(
    (l) => l.minutesUntilListing !== null && l.minutesUntilListing > 0,
  ) ?? [];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Crosshair className="w-5 h-5 text-primary" />
            {t("listingsTitle")}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">{t("listingsSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
          </span>
          {t("scanning5cex")}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard label={t("totalDetected")} value={stats?.totalFound ?? 0} />
        <StatCard label={t("sniperReady")} value={stats?.sniperReadyCount ?? 0} highlight />
        <StatCard label={t("upcoming")} value={stats?.upcomingCount ?? 0} />
        <StatCard label={t("recent")} value={stats?.recentCount ?? 0} />
      </div>

      {/* Source breakdown */}
      {stats?.bySource && Object.keys(stats.bySource).length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {Object.entries(stats.bySource).map(([source, count]) => (
            <Badge
              key={source}
              variant="outline"
              className={cn("text-xs", SOURCE_COLORS[source] ?? "text-muted-foreground")}
            >
              {source}: {count}
            </Badge>
          ))}
        </div>
      )}

      {/* Sniper Ready Section */}
      {sniperReady.length > 0 && (
        <div className="border border-emerald-400/30 rounded-md bg-emerald-400/5 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-semibold text-emerald-400">
              {t("sniperReadySection").replace("{n}", String(sniperReady.length))}
            </span>
          </div>
          <div className="space-y-2">
            {sniperReady.slice(0, 5).map((l) => (
              <div key={l.id} className="flex items-center gap-3 text-xs">
                <Badge variant="outline" className={cn("shrink-0", SOURCE_COLORS[l.source])}>
                  {l.source}
                </Badge>
                <span className="font-mono font-bold text-foreground">{l.symbol}</span>
                <span className="text-muted-foreground truncate">{l.notes}</span>
                {l.pairAddress && (
                  <a
                    href={`https://etherscan.io/address/${l.pairAddress}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline shrink-0"
                  >
                    {t("contract")}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upcoming Listings */}
      {upcoming.length > 0 && (
        <div className="border border-yellow-400/30 rounded-md bg-yellow-400/5 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-yellow-400" />
            <span className="text-sm font-semibold text-yellow-400">
              {t("upcomingSection").replace("{n}", String(upcoming.length))}
            </span>
          </div>
          <div className="space-y-2">
            {upcoming.slice(0, 5).map((l) => (
              <div key={l.id} className="flex items-center gap-3 text-xs">
                <Badge variant="outline" className={cn("shrink-0", SOURCE_COLORS[l.source])}>
                  {l.source}
                </Badge>
                <span className="font-mono font-bold text-foreground">{l.symbol}</span>
                <span className="text-yellow-400 font-mono">
                  T-{formatCountdown(l.minutesUntilListing, lang)}
                </span>
                {l.listingTime && (
                  <span className="text-muted-foreground">
                    {new Date(l.listingTime).toLocaleString(lang === "ar" ? "ar-SA" : "en-US")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All Listings Table */}
      <div className="rounded-md border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <span className="text-sm font-medium">{t("allDetectedListings")}</span>
          <span className="text-xs text-muted-foreground">{t("refreshesEvery30s")}</span>
        </div>

        {!listings || listings.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <Globe className="w-8 h-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm">{t("scanningExchanges")}</p>
            <p className="text-xs mt-1">{t("scanningExchangesSub")}</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground bg-muted/30">
                <th className="p-3 font-medium">{t("colSource")}</th>
                <th className="p-3 font-medium">{t("colSymbol")}</th>
                <th className="p-3 font-medium">{t("colStatus")}</th>
                <th className="p-3 font-medium">{t("colCountdown")}</th>
                <th className="p-3 font-medium">{t("colSniper")}</th>
                <th className="p-3 font-medium">{t("colDetected")}</th>
                <th className="p-3 font-medium">{t("colNotes")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-sm">
              {listings.map((l) => {
                const statusMeta = getStatusMeta(l.status);
                return (
                  <tr
                    key={l.id}
                    className={cn(
                      "hover:bg-muted/20 transition-colors",
                      l.sniperReady && "bg-emerald-500/5",
                    )}
                  >
                    <td className="p-3">
                      <Badge
                        variant="outline"
                        className={cn("text-xs", SOURCE_COLORS[l.source] ?? "text-muted-foreground")}
                      >
                        {l.source}
                      </Badge>
                    </td>
                    <td className="p-3 font-mono font-bold">{l.symbol}</td>
                    <td className="p-3">
                      <span className={cn("text-xs font-medium", statusMeta.color)}>
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-xs">
                      {l.minutesUntilListing !== null ? (
                        <span className={l.minutesUntilListing <= 0 ? "text-emerald-400 font-bold" : "text-yellow-400"}>
                          {formatCountdown(l.minutesUntilListing, lang)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      {l.sniperReady ? (
                        <CheckCircle className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-muted-foreground/30" />
                      )}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {timeAgo(l.announcedAt, lang)}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground max-w-xs truncate">
                      {l.pairAddress ? (
                        <a
                          href={`https://etherscan.io/address/${l.pairAddress}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline"
                        >
                          {l.notes}
                        </a>
                      ) : (
                        l.notes
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Info */}
      <div className="border border-border/50 rounded-md p-4 bg-card/50 text-xs text-muted-foreground space-y-1">
        <p className="font-medium text-foreground flex items-center gap-1">
          <Crosshair className="w-3 h-3" /> {t("sniperStrategyTitle")}
        </p>
        <p>{t("sniperLine1")}</p>
        <p>{t("sniperLine2")}</p>
        <p>{t("sniperLine3")}</p>
        <p className="text-yellow-400">{t("sniperRisk")}</p>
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
