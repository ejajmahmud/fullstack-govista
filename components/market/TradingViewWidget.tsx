import * as React from "react";
import { cn } from "@/lib/utils";

type Props = {
  /** Embed script filename, e.g. "embed-widget-advanced-chart.js". */
  src: string;
  /** Widget JSON config (passed verbatim to TradingView). */
  config: Record<string, unknown>;
  height?: number | string;
  className?: string;
};

/**
 * TradingViewWidget — SSR-safe loader for TradingView's free embeddable
 * widgets. Injects the external script with the config payload on mount,
 * cleans up on unmount (handles React strict-mode double-invoke), and shows a
 * shimmer skeleton until the script loads.
 */
export function TradingViewWidget({ src, config, height = 400, className }: Props) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = React.useState(false);
  const h = typeof height === "number" ? `${height}px` : height;
  const configKey = JSON.stringify(config);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setLoaded(false);
    container.replaceChildren();

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.height = h;
    container.appendChild(widget);

    const script = document.createElement("script");
    script.src = `https://s3.tradingview.com/external-embedding/${src}`;
    script.type = "text/javascript";
    script.async = true;
    // Trusted, code-defined JSON config (no user input). Use .text, not innerHTML.
    script.text = configKey;
    container.appendChild(script);

    const onLoad = () => setLoaded(true);
    script.addEventListener("load", onLoad);
    const fallback = window.setTimeout(() => setLoaded(true), 3500);

    return () => {
      script.removeEventListener("load", onLoad);
      window.clearTimeout(fallback);
      container.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, configKey, h]);

  return (
    <div className={cn("relative", className)} style={{ height: h }}>
      {!loaded && (
        <div
          className="skeleton-shimmer absolute inset-0 z-10 rounded-xl"
          aria-hidden
        />
      )}
      <div
        ref={containerRef}
        className="tradingview-widget-container h-full"
        style={{ height: h }}
      />
    </div>
  );
}
