import { useGetScanHistory, useGetProfitHistory } from "@workspace/api-client-react";
import { formatPercent, formatNumber } from "../lib/format";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { format } from "date-fns";
import { useI18n } from "../lib/i18n";

export default function HistoryPage() {
  const { t } = useI18n();
  const { data: history } = useGetScanHistory({ limit: 50 });
  const { data: profitData } = useGetProfitHistory();

  return (
    <div className="p-3 md:p-6 flex flex-col gap-4 md:gap-6 h-full">
      <div>
        <h1 className="text-xl font-semibold">{t("historyTitle")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("historySubtitle")}</p>
      </div>

      {/* Chart Section */}
      <div className="border border-border bg-card rounded-md p-4 h-72">
        <h3 className="text-sm font-semibold mb-4 text-muted-foreground">
          {t("bestNetProfit")} (%)
        </h3>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={profitData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="timestamp"
              tickFormatter={(val) => format(new Date(val), "HH:mm")}
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              tickLine={false}
              axisLine={false}
              minTickGap={30}
            />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              tickLine={false}
              axisLine={false}
              tickFormatter={(val) => `${val}%`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                borderColor: "hsl(var(--border))",
              }}
              itemStyle={{ color: "hsl(var(--foreground))" }}
              labelFormatter={(val) => format(new Date(val), "HH:mm:ss")}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
            <Line
              type="stepAfter"
              dataKey="bestOpportunityPercent"
              name={t("colBestProfit")}
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="avgOpportunityPercent"
              name={t("colNetProfit")}
              stroke="hsl(var(--muted-foreground))"
              strokeWidth={1}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Table – desktop */}
      <div className="hidden md:flex border border-border bg-card rounded-md flex-1 overflow-hidden flex-col">
        <div className="p-4 border-b border-border bg-muted/20">
          <h3 className="text-sm font-semibold">{t("historyTitle")}</h3>
        </div>
        <div className="overflow-auto flex-1">
          <table className="w-full text-start border-collapse">
            <thead className="sticky top-0 bg-card border-b border-border shadow-sm">
              <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                <th className="p-3 font-medium">{t("colScannedAt")}</th>
                <th className="p-3 font-medium text-end">{t("colOppsFound")}</th>
                <th className="p-3 font-medium text-end">{t("colBestProfit")}</th>
                <th className="p-3 font-medium">{t("colAsset")}</th>
                <th className="p-3 font-medium text-end">{t("colDuration")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-sm">
              {!history || history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">{t("noHistory")}</td>
                </tr>
              ) : (
                history.map((record) => (
                  <tr key={record.id} className="hover:bg-muted/10 font-mono">
                    <td className="p-3 text-muted-foreground">{format(new Date(record.scannedAt), "HH:mm:ss.SSS")}</td>
                    <td className="p-3 text-end">{record.opportunitiesFound}</td>
                    <td className="p-3 text-end">
                      <span className={record.bestProfit > 0 ? "text-green-500" : "text-muted-foreground"}>
                        {formatPercent(record.bestProfit)}
                      </span>
                    </td>
                    <td className="p-3">{record.symbol || "—"}</td>
                    <td className="p-3 text-end text-muted-foreground">{formatNumber(record.duration, 0)}ms</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards – mobile */}
      <div className="md:hidden space-y-2 pb-4">
        {!history || history.length === 0 ? (
          <div className="text-center text-muted-foreground py-10">{t("noHistory")}</div>
        ) : (
          history.map((record) => (
            <div key={record.id} className="border border-border bg-card rounded-lg p-3 flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-xs text-muted-foreground">
                  {format(new Date(record.scannedAt), "HH:mm:ss")}
                </span>
                <span className="text-xs font-mono text-foreground">{record.symbol || "—"}</span>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono">
                <div className="text-center">
                  <div className="text-muted-foreground text-[10px]">{t("colOppsFound")}</div>
                  <div>{record.opportunitiesFound}</div>
                </div>
                <div className="text-center">
                  <div className="text-muted-foreground text-[10px]">{t("colBestProfit")}</div>
                  <div className={record.bestProfit > 0 ? "text-green-500" : "text-muted-foreground"}>
                    {formatPercent(record.bestProfit)}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-muted-foreground text-[10px]">{t("colDuration")}</div>
                  <div className="text-muted-foreground">{formatNumber(record.duration, 0)}ms</div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
