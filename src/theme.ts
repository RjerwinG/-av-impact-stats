import { useLayoutEffect, useState } from "react";

export interface GrokTheme {
  border: { subtle: string; default: string; strong: string; focus: string };
  bg: { subtle: string; base: string; page: string };
  fill: {
    successSubtle: string;
    dangerSubtle: string;
    accentSubtle: string;
    warningSubtle: string;
  };
  radius: { md: string; sm: string };
  text: {
    primary: string;
    secondary: string;
    tertiary: string;
    success: string;
    danger: string;
  };
  font: {
    family: string;
    mono: string;
    caption: { fontSize: string };
    label: { fontSize: string };
    body1: { fontSize: string };
    body2: { fontSize: string };
  };
  weight: { semibold: number };
  motion: { hover: string; easing: string };
  accent: string;
}

const family = '"Segoe UI", "Avenir Next", system-ui, sans-serif';
const mono = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';

const shared = {
  radius: { md: "10px", sm: "6px" },
  font: {
    family,
    mono,
    caption: { fontSize: "12px" },
    label: { fontSize: "12px" },
    body1: { fontSize: "16px" },
    body2: { fontSize: "14px" },
  },
  weight: { semibold: 600 },
  motion: { hover: "120ms", easing: "ease" },
  accent: "#2563EB",
};

export const lightTheme: GrokTheme = {
  ...shared,
  border: {
    subtle: "#e1e7ec",
    default: "#cfd8e0",
    strong: "#8ea0b0",
    focus: "#2563EB",
  },
  bg: { base: "#ffffff", subtle: "#f3f6f8", page: "#e8eef3" },
  fill: {
    successSubtle: "#e5f6ea",
    dangerSubtle: "#fde8e8",
    accentSubtle: "#e7f0ff",
    warningSubtle: "#fff1e0",
  },
  text: {
    primary: "#14202b",
    secondary: "#4b5b6a",
    tertiary: "#6b7c8a",
    success: "#157a3a",
    danger: "#c42323",
  },
};

export const darkTheme: GrokTheme = {
  ...shared,
  border: {
    subtle: "#2a3642",
    default: "#3a4a5a",
    strong: "#8ea0b0",
    focus: "#60a5fa",
  },
  bg: { base: "#151c24", subtle: "#1d2630", page: "#0c1218" },
  fill: {
    successSubtle: "#12301f",
    dangerSubtle: "#3f1518",
    accentSubtle: "#172a4a",
    warningSubtle: "#3a2a14",
  },
  text: {
    primary: "#f2f5f7",
    secondary: "#b4c0ca",
    tertiary: "#8b9bab",
    success: "#4ade80",
    danger: "#f87171",
  },
};

function prefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme(theme: GrokTheme, dark: boolean) {
  const root = document.documentElement;
  root.style.colorScheme = dark ? "dark" : "light";
  const vars: Record<string, string> = {
    "--bg-page": theme.bg.page,
    "--bg-base": theme.bg.base,
    "--bg-subtle": theme.bg.subtle,
    "--text-primary": theme.text.primary,
    "--text-secondary": theme.text.secondary,
    "--text-tertiary": theme.text.tertiary,
    "--text-success": theme.text.success,
    "--text-danger": theme.text.danger,
    "--border-subtle": theme.border.subtle,
    "--border-default": theme.border.default,
    "--border-strong": theme.border.strong,
    "--border-focus": theme.border.focus,
    "--fill-success": theme.fill.successSubtle,
    "--fill-danger": theme.fill.dangerSubtle,
    "--fill-accent": theme.fill.accentSubtle,
    "--fill-warning": theme.fill.warningSubtle,
    "--accent": theme.accent,
    "--font-family": theme.font.family,
    "--font-mono": theme.font.mono,
  };
  for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
}

export function useGrokTheme(): GrokTheme {
  const [dark, setDark] = useState(() => typeof window !== "undefined" && prefersDark());
  const theme = dark ? darkTheme : lightTheme;

  useLayoutEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(mq.matches);
    sync();
    applyTheme(mq.matches ? darkTheme : lightTheme, mq.matches);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    applyTheme(theme, dark);
  }, [theme, dark]);

  return theme;
}
