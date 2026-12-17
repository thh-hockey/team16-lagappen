import { useEffect, useState, type ReactNode } from "react";
import { useMockData } from "../config";
import { resolveImage } from "../data/graph";

/** <img> för bilder i SharePoint – hämtas med den inloggades behörighet. Visar `fallback` tills bilden finns. */
export function SpImage({ src, className, fallback = null }: { src?: string; className?: string; fallback?: ReactNode }) {
  const [shown, setShown] = useState<{ src: string; url?: string } | null>(null);

  useEffect(() => {
    if (!src || useMockData) return;
    let alive = true;
    resolveImage(src).then((url) => alive && setShown({ src, url }));
    return () => { alive = false; };
  }, [src]);

  const url = useMockData ? src : shown && shown.src === src ? shown.url : undefined;
  return url ? <img className={className} src={url} alt="" /> : <>{fallback}</>;
}
