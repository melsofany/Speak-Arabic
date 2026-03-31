import { useState, useEffect } from "react";
import { cn } from "../lib/format";

export function Countdown({ targetDate, onExpire }: { targetDate: string, onExpire?: () => void }) {
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    const target = new Date(targetDate).getTime();
    
    const updateTime = () => {
      const now = new Date().getTime();
      const diff = Math.max(0, Math.floor((target - now) / 1000));
      setTimeLeft(diff);
      if (diff === 0 && onExpire) {
        onExpire();
      }
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [targetDate, onExpire]);

  return (
    <span className={cn(
      "font-mono text-xs",
      timeLeft <= 5 ? "text-destructive" : "text-muted-foreground"
    )}>
      {timeLeft}s
    </span>
  );
}
