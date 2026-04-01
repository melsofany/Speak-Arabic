import { Link, useLocation } from "wouter";
import { useGetExchangesStatus, useGetArbitrageSummary } from "@workspace/api-client-react";
import { formatCurrency, formatPercent } from "../lib/format";
import {
  Activity, BarChart2, Settings, History, AlertTriangle,
  ShieldAlert, Triangle, Eye, Crosshair, Languages, Menu, X,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { useI18n } from "../lib/i18n";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [isEmergencyStopped, setIsEmergencyStopped] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { t, lang, setLang } = useI18n();

  const { data: exchanges } = useGetExchangesStatus({ query: { refetchInterval: 10000 } });
  const { data: summary } = useGetArbitrageSummary({ query: { refetchInterval: 8000 } });

  const navGroups = [
    {
      label: t("navCore"),
      items: [
        { href: "/", label: t("navLiveArb"), icon: Activity },
        { href: "/prices", label: t("navPriceMatrix"), icon: BarChart2 },
      ],
    },
    {
      label: t("navAdvanced"),
      items: [
        { href: "/triangular", label: t("navTriangular"), icon: Triangle },
        { href: "/mempool", label: t("navMempool"), icon: Eye },
        { href: "/listings", label: t("navListings"), icon: Crosshair },
      ],
    },
    {
      label: t("navData"),
      items: [
        { href: "/history", label: t("navHistory"), icon: History },
        { href: "/settings", label: t("navSettings"), icon: Settings },
      ],
    },
  ];

  const handleEmergencyStop = useCallback(() => {
    setIsEmergencyStopped((prev) => !prev);
  }, []);

  const toggleLang = () => setLang(lang === "en" ? "ar" : "en");

  const closeSidebar = () => setSidebarOpen(false);

  useEffect(() => {
    closeSidebar();
  }, [location]);

  const SidebarContent = () => (
    <>
      <div className="h-16 flex items-center px-4 border-b border-border">
        <div className="flex items-center gap-2 font-bold text-lg text-primary flex-1">
          <Activity className="w-5 h-5 shrink-0" />
          <span className="font-mono tracking-tight">{t("appName")}</span>
        </div>
        <button
          className="md:hidden p-1 rounded text-muted-foreground hover:text-foreground"
          onClick={closeSidebar}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 py-4 px-2 space-y-4 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = location === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors ${
                      isActive
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-border">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          {t("navExchanges")}
        </h3>
        <div className="space-y-2">
          {exchanges?.map((ex) => (
            <div key={ex.name} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    ex.online
                      ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"
                      : "bg-red-500"
                  }`}
                />
                <span className="text-muted-foreground text-sm">{ex.name}</span>
              </div>
              <span className="text-xs font-mono text-muted-foreground">
                {ex.latencyMs ? `${ex.latencyMs}ms` : "---"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden text-sm">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={closeSidebar}
        />
      )}

      {/* Sidebar – desktop static / mobile drawer */}
      <aside
        className="fixed md:static inset-y-0 start-0 z-50 w-72 md:w-64 border-e border-border bg-card flex flex-col shrink-0 transition-transform duration-300 ease-in-out"
        style={{
          transform: sidebarOpen
            ? "translateX(0)"
            : window.innerWidth < 768
            ? lang === "ar"
              ? "translateX(100%)"
              : "translateX(-100%)"
            : "translateX(0)",
        }}
      >
        <SidebarContent />
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-14 md:h-16 border-b border-border bg-background flex items-center justify-between px-4 md:px-6 shrink-0 gap-3">
          {/* Hamburger (mobile only) */}
          <button
            className="md:hidden p-1.5 rounded text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Stats (hidden on small screens) */}
          <div className="hidden sm:flex items-center gap-4 flex-1 overflow-hidden">
            {summary && (
              <>
                <Stat label={t("statLiveOpps")} value={summary.totalOpportunities} />
                <div className="w-px h-8 bg-border" />
                <Stat
                  label={t("statBestProfit")}
                  value={formatPercent(summary.bestNetProfit)}
                  valueClass="profit-text"
                />
                <div className="w-px h-8 bg-border hidden md:block" />
                <Stat
                  label={t("statTotalVolume")}
                  value={formatCurrency(summary.totalVolumeUsd, 0)}
                  className="hidden md:flex"
                />
              </>
            )}
          </div>

          {/* Mobile app name */}
          <div className="flex sm:hidden items-center gap-2 font-bold text-primary flex-1">
            <Activity className="w-4 h-4" />
            <span className="font-mono text-sm">{t("appName")}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={toggleLang}
              className="h-8 gap-1.5 font-mono text-xs border-border text-muted-foreground hover:text-foreground px-2.5"
            >
              <Languages className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">{t("switchLang")}</span>
            </Button>

            {isEmergencyStopped && (
              <Badge variant="destructive" className="animate-pulse hidden sm:inline-flex">
                {t("systemHalted")}
              </Badge>
            )}
            <Button
              variant={isEmergencyStopped ? "default" : "destructive"}
              size="sm"
              onClick={handleEmergencyStop}
              className="font-mono text-xs uppercase tracking-wider h-8 px-2.5 md:px-4"
            >
              <AlertTriangle className="w-4 h-4 md:me-2" />
              <span className="hidden md:inline">
                {isEmergencyStopped ? t("resumeScan") : t("emergencyStop")}
              </span>
            </Button>
          </div>
        </header>

        {/* Page content */}
        <div className="flex-1 overflow-auto bg-[#050811] relative">
          {isEmergencyStopped && (
            <div className="absolute inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-6">
              <div className="text-center">
                <ShieldAlert className="w-14 h-14 text-destructive mx-auto mb-4" />
                <h2 className="text-xl font-bold text-foreground">{t("scannerHalted")}</h2>
                <p className="text-muted-foreground mt-2 text-sm">{t("scannerPaused")}</p>
              </div>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}

function Stat({
  label,
  value,
  valueClass = "text-foreground font-mono font-medium",
  className = "",
}: {
  label: string;
  value: string | number;
  valueClass?: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-col ${className}`}>
      <span className="text-[10px] text-muted-foreground uppercase tracking-widest whitespace-nowrap">
        {label}
      </span>
      <span className={valueClass}>{value}</span>
    </div>
  );
}
