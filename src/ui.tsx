import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { useGrokTheme } from "./theme";

export type TableCell = string | { text: string; tone?: "success" | "danger" };

export { useGrokTheme };

export function Page({
  title,
  summary,
  width = "wide",
  brand,
  style,
  children,
}: {
  title: string;
  summary: string;
  width?: string;
  brand?: ReactNode;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={`page page-${width}`} style={style}>
      {brand ?? (
        <>
          <h1>{title}</h1>
          <p className="page-summary">{summary}</p>
        </>
      )}
      {children}
    </div>
  );
}

export function Section({
  heading,
  caption,
  actions,
  collapsible = false,
  defaultOpen = true,
  children,
}: {
  heading: ReactNode;
  caption?: string;
  actions?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = !collapsible || open;
  return (
    <section className="section">
      <h2>
        {collapsible ? (
          <button
            type="button"
            className="section-toggle"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            <span>{heading}</span>
            <span className="section-chevron">{open ? "Hide" : "Show"}</span>
          </button>
        ) : (
          heading
        )}
      </h2>
      {caption ? <p className="section-caption">{caption}</p> : null}
      {actions}
      {shown ? children : null}
    </section>
  );
}

function Glyph({ name }: { name: "refresh" | "plus" }) {
  if (name === "plus") {
    return (
      <svg className="btn-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 2.5v11M2.5 8h11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="btn-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M13.2 8a5.2 5.2 0 1 1-1.5-3.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13.4 2.6v3.1H10.3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Button({
  label,
  variant = "quiet",
  onClick,
  disabled,
  icon,
}: {
  label: string;
  variant?: "primary" | "quiet";
  onClick?: () => void;
  disabled?: boolean;
  icon?: "refresh" | "plus";
}) {
  return (
    <button type="button" className={`btn btn-${variant}`} onClick={onClick} disabled={disabled}>
      {icon ? <Glyph name={icon} /> : null}
      {label}
    </button>
  );
}

export function Input({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function Text({ children }: { children: ReactNode }) {
  return <p className="text">{children}</p>;
}

export function Metrics({
  metrics,
}: {
  metrics: { value: string; label: string; detail?: string; tone?: "success" | "danger" }[];
}) {
  return (
    <div className="metrics">
      {metrics.map((metric) => (
        <div key={metric.label} className="metric">
          <div className={`metric-value${metric.tone ? ` tone-${metric.tone}` : ""}`}>{metric.value}</div>
          <div className="metric-label">{metric.label}</div>
          {metric.detail ? <div className="metric-detail">{metric.detail}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Rows({
  rows,
}: {
  rows: { lead: string; title: string; detail: string }[];
}) {
  return (
    <div className="info-rows">
      {rows.map((row) => (
        <div key={row.lead} className="info-row">
          <div className="info-lead">{row.lead}</div>
          <div>
            <div className="info-title">{row.title}</div>
            <div className="info-detail">{row.detail}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function cellText(cell: TableCell): string {
  return typeof cell === "string" ? cell : cell.text;
}

function cellTone(cell: TableCell): "success" | "danger" | undefined {
  return typeof cell === "string" ? undefined : cell.tone;
}

export function Table({
  columns,
  align,
  rows,
  headerClassName,
}: {
  columns: string[];
  align?: ("start" | "end" | "center")[];
  rows: TableCell[][];
  headerClassName?: (column: string, index: number) => string | undefined;
}) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th
                key={column}
                className={headerClassName?.(column, index)}
                style={{ textAlign: align?.[index] ?? "start" }}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => {
            const label = cellText(row[1] ?? "");
            return (
              <tr key={`${label}-${rowIndex}`} className={label === "Team Total" ? "total-row" : undefined}>
                {row.map((cell, cellIndex) => {
                  const tone = cellTone(cell);
                  return (
                    <td
                      key={`${columns[cellIndex] ?? cellIndex}-${rowIndex}`}
                      className={tone ? `tone-${tone}` : undefined}
                      style={{ textAlign: align?.[cellIndex] ?? "start" }}
                    >
                      {cellText(cell)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ConnectionsList({
  items,
  emptyHint,
}: {
  items: { key: string; label: string; detail?: string }[];
  emptyHint: string;
}) {
  if (items.length === 0) {
    return <p className="av-connections-hint">{emptyHint}</p>;
  }
  return (
    <ul className="av-connections">
      {items.map((item) => (
        <li key={item.key}>
          <span>{item.label}</span>
          {item.detail ? <span className="av-connections-detail">{item.detail}</span> : null}
        </li>
      ))}
    </ul>
  );
}

export function CodeBlock({ language, children }: { language?: string; children: ReactNode }) {
  return (
    <pre className="code-block" data-language={language}>
      <code>{children}</code>
    </pre>
  );
}
