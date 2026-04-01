import { useGetSettings, useUpdateSettings, useSaveApiKey, useDeleteApiKey } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Key, Trash2, Save, RefreshCw } from "lucide-react";
import { useI18n } from "../lib/i18n";

export default function Settings() {
  const { t, lang } = useI18n();
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const saveApiKey = useSaveApiKey();
  const deleteApiKey = useDeleteApiKey();
  const { toast } = useToast();

  const [minProfit, setMinProfit] = useState<string>("");
  const [minLiquidity, setMinLiquidity] = useState<string>("");
  const [maxSlippage, setMaxSlippage] = useState<string>("");

  const [newKeyExchange, setNewKeyExchange] = useState("");
  const [newApiKey, setNewApiKey] = useState("");
  const [newApiSecret, setNewApiSecret] = useState("");

  useEffect(() => {
    if (settings) {
      setMinProfit(settings.minProfitPercent.toString());
      setMinLiquidity(settings.minLiquidityScore.toString());
      setMaxSlippage(settings.maxSlippagePercent.toString());
    }
  }, [settings]);

  const handleSaveSettings = () => {
    updateSettings.mutate(
      {
        data: {
          minProfitPercent: parseFloat(minProfit),
          minLiquidityScore: parseFloat(minLiquidity),
          maxSlippagePercent: parseFloat(maxSlippage),
        },
      },
      {
        onSuccess: () => toast({ title: t("settingsSaved") }),
        onError: () => toast({ title: "Error saving settings", variant: "destructive" }),
      },
    );
  };

  const handleSaveApiKey = () => {
    if (!newKeyExchange || !newApiKey || !newApiSecret) return;
    saveApiKey.mutate(
      { data: { exchange: newKeyExchange, apiKey: newApiKey, apiSecret: newApiSecret } },
      {
        onSuccess: () => {
          toast({ title: t("settingsSaved") });
          setNewKeyExchange("");
          setNewApiKey("");
          setNewApiSecret("");
        },
      },
    );
  };

  const handleDeleteApiKey = (exchange: string) => {
    deleteApiKey.mutate(exchange, {
      onSuccess: () => toast({ title: `Removed key for ${exchange}` }),
    });
  };

  if (isLoading) return null;

  return (
    <div className="p-3 md:p-6 max-w-4xl">
      <div className="mb-6 md:mb-8">
        <h1 className="text-lg md:text-xl font-semibold">{t("settingsTitle")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("settingsSubtitle")}</p>
      </div>

      <div className="grid gap-5 md:gap-8">
        {/* Scanner Settings */}
        <section className="border border-border bg-card rounded-md p-4 md:p-6">
          <div className="flex items-center justify-between mb-4 md:mb-6">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-primary" />
              {t("settingsTitle")}
            </h2>
            <Button onClick={handleSaveSettings} size="sm">
              <Save className="w-4 h-4 me-2" />
              {t("saveSettings")}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <Label>{t("minProfitLabel")}</Label>
              <Input
                type="number"
                step="0.01"
                value={minProfit}
                onChange={(e) => setMinProfit(e.target.value)}
                className="font-mono bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label>{t("minLiquidityLabel")}</Label>
              <Input
                type="number"
                value={minLiquidity}
                onChange={(e) => setMinLiquidity(e.target.value)}
                className="font-mono bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label>{t("maxSlippageLabel")}</Label>
              <Input
                type="number"
                step="0.1"
                value={maxSlippage}
                onChange={(e) => setMaxSlippage(e.target.value)}
                className="font-mono bg-background"
              />
            </div>
          </div>
        </section>

        {/* API Keys */}
        <section className="border border-border bg-card rounded-md p-4 md:p-6">
          <div className="mb-4 md:mb-6">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <Key className="w-5 h-5 text-primary" />
              {t("apiKeysTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("apiKeysSubtitle")}</p>
          </div>

          <div className="space-y-3 mb-6 md:mb-8">
            {settings?.apiKeys.map((key) => (
              <div
                key={key.exchange}
                className="flex items-center justify-between p-3 border border-border bg-background rounded-md"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-semibold w-20 shrink-0">{key.exchange}</span>
                  {key.hasKey ? (
                    <span className="font-mono text-sm text-muted-foreground">{key.maskedKey}</span>
                  ) : (
                    <span className="text-sm text-destructive">
                      {lang === "ar" ? "غير متصل" : "Not connected"}
                    </span>
                  )}
                </div>
                {key.hasKey && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteApiKey(key.exchange)}
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-6">
            <h3 className="text-sm font-medium mb-4">{t("apiKeysTitle")}</h3>
            <div className="flex gap-4 items-end flex-wrap">
              <div className="space-y-2 flex-1 min-w-32">
                <Label>{t("colExchange")}</Label>
                <select
                  className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                  value={newKeyExchange}
                  onChange={(e) => setNewKeyExchange(e.target.value)}
                >
                  <option value="">—</option>
                  <option value="Binance">Binance</option>
                  <option value="KuCoin">KuCoin</option>
                  <option value="Bybit">Bybit</option>
                  <option value="Gate.io">Gate.io</option>
                  <option value="OKX">OKX</option>
                  <option value="MEXC">MEXC</option>
                </select>
              </div>
              <div className="space-y-2 flex-1 min-w-32">
                <Label>API Key</Label>
                <Input
                  type="password"
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-2 flex-1 min-w-32">
                <Label>API Secret</Label>
                <Input
                  type="password"
                  value={newApiSecret}
                  onChange={(e) => setNewApiSecret(e.target.value)}
                  className="font-mono"
                />
              </div>
              <Button
                onClick={handleSaveApiKey}
                disabled={!newKeyExchange || !newApiKey || !newApiSecret}
              >
                {t("saveSettings")}
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
