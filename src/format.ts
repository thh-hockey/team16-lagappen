/** Ett decimaltecken med svenskt komma, "–" om värdet saknas. */
export const round1 = (n?: number) => (n == null ? "–" : String(Math.round(n * 10) / 10).replace(".", ","));
