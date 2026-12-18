import { useEffect, useState, type ReactNode } from "react";
import { useMockData } from "../config";
import { resolveImage } from "../data/graph";

/**
 * <img> för bilder i SharePoint – hämtas med den inloggades behörighet. Visar `fallback` tills bilden finns,
 * och även om bilden inte går att visa (trasig länk, fel format) – aldrig en trasig bild.
 */
export function SpImage({ src, className, fallback = null }: { src?: string; className?: string; fallback?: ReactNode }) {
  const [shown, setShown] = useState<{ src: string; url?: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!src || useMockData) return;
    let alive = true;
    resolveImage(src).then((url) => alive && setShown({ src, url }));
    return () => { alive = false; };
  }, [src]);

  const url = useMockData ? src : shown && shown.src === src ? shown.url : undefined;
  if (!url || failed === url) return <>{fallback}</>;
  return (
    <img className={className} src={url} alt="" onError={() => {
      console.warn("Team 16: bilden gick inte att visa:", src);
      setFailed(url);
    }} />
  );
}
