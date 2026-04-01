import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { useEffect } from "react";
import { I18nProvider } from "./lib/i18n";

import Layout from "./components/layout";
import Dashboard from "./pages/dashboard";
import Prices from "./pages/prices";
import HistoryPage from "./pages/history";
import Settings from "./pages/settings";
import TriangularPage from "./pages/triangular";
import MempoolPage from "./pages/mempool";
import ListingsPage from "./pages/listings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/triangular" component={TriangularPage} />
        <Route path="/mempool" component={MempoolPage} />
        <Route path="/listings" component={ListingsPage} />
        <Route path="/prices" component={Prices} />
        <Route path="/history" component={HistoryPage} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

export default App;
