import { type CSSProperties } from "react";
export function DesignChart({
  heights,
  labels,
  name,
  emphasis = 5,
}: {
  heights: number[];
  labels: string[];
  name: string;
  emphasis?: number;
}) {
  return (
    <figure className="design-chart" aria-label={name}>
      <div className="chart-bars" aria-hidden="true">
        {heights.map((value, i) => (
          <i
            key={i}
            className={i >= heights.length - emphasis ? "ink" : ""}
            style={
              {
                "--bar-height": `${value}%`,
                "--delay": `${i * 10}ms`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <figcaption>
        {labels.map((k) => (
          <span key={k}>{k}</span>
        ))}
      </figcaption>
    </figure>
  );
}
