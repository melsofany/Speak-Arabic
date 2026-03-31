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
  Legend
} from "recharts";
import { format } from "date-fns";

export default function HistoryPage() {
  const { data: history } = useGetScanHistory({ limit: 50 });
  const { data: profitData } = useGetProfitHistory();

  return (
    <div className="p-6 flex flex-col gap-6 h-full">
      <div>
        <h1 className="text-xl font-semibold">Scan History</h1>
        <p className="text-sm text-muted-foreground mt-1">Historical opportunity trends and execution logs.</p>
      </div>

      {/* Chart Section */}
      <div className="border border-border bg-card rounded-md p-4 h-72">
        <h3 className="text-sm font-semibold mb-4 text-muted-foreground">Maximum Spread Over Time (%)</h3>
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
              contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
              itemStyle={{ color: 'hsl(var(--foreground))' }}
              labelFormatter={(val) => format(new Date(val), "HH:mm:ss")}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Line 
              type="stepAfter" 
              dataKey="bestOpportunityPercent" 
              name="Best Profit" 
              stroke="hsl(var(--primary))" 
              strokeWidth={2} 
              dot={false}
            />
            <Line 
              type="monotone" 
              dataKey="avgOpportunityPercent" 
              name="Avg Profit" 
              stroke="hsl(var(--muted-foreground))" 
              strokeWidth={1} 
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Table Section */}
      <div className="border border-border bg-card rounded-md flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border bg-muted/20">
          <h3 className="text-sm font-semibold">Recent Scan Logs</h3>
        </div>
        <div className="overflow-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-card border-b border-border shadow-sm">
              <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                <th className="p-3 font-medium">Timestamp</th>
                <th className="p-3 font-medium text-right">Opps Found</th>
                <th className="p-3 font-medium text-right">Best Profit</th>
                <th className="p-3 font-medium">Top Symbol</th>
                <th className="p-3 font-medium text-right">Scan Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-sm">
              {history?.map((record) => (
                <tr key={record.id} className="hover:bg-muted/10 font-mono">
                  <td className="p-3 text-muted-foreground">{format(new Date(record.scannedAt), "HH:mm:ss.SSS")}</td>
                  <td className="p-3 text-right">{record.opportunitiesFound}</td>
                  <td className="p-3 text-right">
                    <span className={record.bestProfit > 0 ? "text-green-500" : "text-muted-foreground"}>
                      {formatPercent(record.bestProfit)}
                    </span>
                  </td>
                  <td className="p-3">{record.symbol || '-'}</td>
                  <td className="p-3 text-right text-muted-foreground">{formatNumber(record.duration, 0)}ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
