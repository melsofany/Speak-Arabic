import { useScanArbitrageOpportunities } from "@workspace/api-client-react";
import { formatCurrency, formatPercent, cn } from "../lib/format";
import { Countdown } from "../components/countdown";
import { ArrowRight, ShieldAlert, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "../lib/i18n";

export default function Dashboard() {
  const { t } = useI18n();
  const { data: opportunities, isLoading } = useScanArbitrageOpportunities({
    query: { refetchInterval: 8000 },
  });

  const riskLabel = (r: string) => {
    if (r === "low") return t("riskLow");
    if (r === "medium") return t("riskMedium");
    return t("riskHigh");
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">{t("liveOpportunities")}</h1>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
          </span>
          {t("scanningNetwork")}
        </div>
      </div>

      <div className="rounded-md border border-border bg-card overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground bg-muted/30">
              <th className="p-3 font-medium">{t("colAsset")}</th>
              <th className="p-3 font-medium">{t("colRoute")}</th>
              <th className="p-3 font-medium text-end">{t("colSpread")}</th>
              <th className="p-3 font-medium text-end">{t("colNetProfit")}</th>
              <th className="p-3 font-medium text-end">{t("colMinSize")}</th>
              <th className="p-3 font-medium">{t("colLiquidity")}</th>
              <th className="p-3 font-medium">{t("colRisk")}</th>
              <th className="p-3 font-medium text-end">{t("colExpires")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50 text-sm">
            {isLoading && !opportunities ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Zap className="w-4 h-4 animate-pulse text-primary" />
                    {t("scanningOrderbooks")}
                  </div>
                </td>
              </tr>
            ) : opportunities?.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-muted-foreground">
                  {t("noOpportunities")}
                </td>
              </tr>
            ) : (
              opportunities?.map((opp) => (
                <tr key={opp.id} className="hover:bg-muted/20 transition-colors group">
                  <td className="p-3 font-mono font-medium">{opp.symbol}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground">{opp.buyExchange}</span>
                      <ArrowRight className="w-3 h-3 text-border group-hover:text-primary transition-colors shrink-0" />
                      <span className="text-muted-foreground">{opp.sellExchange}</span>
                    </div>
                  </td>
                  <td className="p-3 text-end font-mono text-muted-foreground">
                    {formatPercent(opp.spreadPercent)}
                  </td>
                  <td className="p-3 text-end">
                    <div className="flex flex-col items-end">
                      <span className="profit-text text-base">{formatPercent(opp.netProfitPercent)}</span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {formatCurrency(opp.netProfitUsd)}
                      </span>
                    </div>
                  </td>
                  <td className="p-3 text-end font-mono text-muted-foreground">
                    {formatCurrency(opp.minTradeSize)}
                  </td>
                  <td className="p-3">
                    <div className="w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={cn(
                          "h-full",
                          opp.liquidityScore > 70
                            ? "bg-green-500"
                            : opp.liquidityScore > 40
                            ? "bg-amber-500"
                            : "bg-red-500",
                        )}
                        style={{ width: `${opp.liquidityScore}%` }}
                      />
                    </div>
                  </td>
                  <td className="p-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] uppercase font-mono border-opacity-50",
                        opp.riskLevel === "low" &&
                          "text-green-500 border-green-500/50 bg-green-500/10",
                        opp.riskLevel === "medium" &&
                          "text-amber-500 border-amber-500/50 bg-amber-500/10",
                        opp.riskLevel === "high" &&
                          "text-red-500 border-red-500/50 bg-red-500/10",
                      )}
                    >
                      {riskLabel(opp.riskLevel)}
                    </Badge>
                  </td>
                  <td className="p-3 text-end">
                    <Countdown
                      targetDate={new Date(
                        Date.now() + opp.expiresInSeconds * 1000,
                      ).toISOString()}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
