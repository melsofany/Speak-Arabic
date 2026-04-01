import { useGetExchangePrices } from "@workspace/api-client-react";
import { formatCurrency, formatPercent } from "../lib/format";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "../lib/i18n";

export default function Prices() {
  const { t } = useI18n();
  const { data: priceData, isLoading } = useGetExchangePrices(undefined, {
    query: { refetchInterval: 10000 },
  });

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-xl font-semibold">{t("pricesTitle")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("pricesSubtitle")}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {isLoading && !priceData ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="border border-border bg-card p-4 rounded-md h-48 animate-pulse" />
          ))
        ) : !priceData || priceData.length === 0 ? (
          <div className="col-span-3 text-center text-muted-foreground py-12">
            <p>{t("noPriceData")}</p>
          </div>
        ) : (
          priceData.map((item) => (
            <div key={item.symbol} className="border border-border bg-card rounded-md flex flex-col">
              <div className="p-4 border-b border-border flex items-center justify-between bg-muted/20">
                <h3 className="font-mono font-bold text-lg">{item.symbol}</h3>
                <Badge variant="outline" className="font-mono text-xs border-primary/50 text-primary bg-primary/10">
                  {t("colSpread")}: {formatPercent(item.maxSpreadPercent)}
                </Badge>
              </div>

              <div className="p-4 flex-1">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground text-start font-normal border-b border-border/50">
                      <th className="pb-2 font-medium">{t("colExchange")}</th>
                      <th className="pb-2 font-medium text-end">{t("colBid")}</th>
                      <th className="pb-2 font-medium text-end">{t("colAsk")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20 font-mono">
                    {item.prices.map((p) => (
                      <tr key={p.exchange}>
                        <td className="py-2 text-muted-foreground">{p.exchange}</td>
                        <td className="py-2 text-end text-green-500/90">{formatCurrency(p.bid, 4)}</td>
                        <td className="py-2 text-end text-red-500/90">{formatCurrency(p.ask, 4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2 border-t border-border bg-muted/10 text-[10px] text-muted-foreground flex justify-between font-mono">
                <span>{new Date(item.updatedAt).toLocaleTimeString()}</span>
                <span>{item.prices.length} {t("navExchanges")}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
