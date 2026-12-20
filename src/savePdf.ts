import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export interface PdfTable {
  title: string;
  columns: string[];
  rows: string[][];
  emphasizeLastRow?: boolean;
}

export interface PdfRequest {
  filename: string;
  sportLabel: string;
  clubName: string;
  opponent: string;
  score: string;
  scoreLabel?: string;
  primaryColor: string;
  secondaryColor: string;
  tables: PdfTable[];
  notes?: string[];
}

function hexToRgb(hex: string): [number, number, number] {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return [227, 106, 18];
  const value = match[1];
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function inkFor(rgb: [number, number, number]): [number, number, number] {
  const luma = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return luma > 0.62 ? [16, 36, 63] : [255, 255, 255];
}

export function safePdfFilename(filename: string): string {
  const trimmed = filename.trim() || "impact-stats.pdf";
  const withoutExt = trimmed.replace(/\.pdf$/i, "");
  const safe = withoutExt
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80) || "impact-stats";
  return `${safe}.pdf`;
}

export function pdfFilename(sport: string, opponent: string): string {
  const day = new Date().toISOString().slice(0, 10);
  const sportSlug = sport
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "sport";
  const slug = opponent
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "opponent";
  return safePdfFilename(`impact-stats-${sportSlug}-${slug}-${day}.pdf`);
}

export function opponentFromLabel(label: string, clubName: string): string {
  const parts = label.split(/\s+vs\.?\s+/i);
  if (parts.length >= 2) {
    const opponent = parts.slice(1).join(" vs ").trim();
    if (opponent) return opponent;
  }
  const trimmed = label.trim();
  if (trimmed && trimmed !== clubName.trim()) return trimmed;
  return "Opponent";
}

export function todayLabel(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function buildStatPdf(request: PdfRequest): jsPDF {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: false });
  const primary = hexToRgb(request.primaryColor);
  const secondary = hexToRgb(request.secondaryColor);
  const width = doc.internal.pageSize.getWidth();
  const club = request.clubName.trim() || "Home Club";
  const opponent = request.opponent.trim() || "Opponent";
  const scoreLabel = request.scoreLabel ?? "Score";

  doc.setFillColor(...secondary);
  doc.rect(0, 0, width, 78, "F");
  doc.setFillColor(...primary);
  doc.rect(0, 78, width, 6, "F");

  doc.setTextColor(...inkFor(secondary));
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Impact Stats", 32, 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(request.sportLabel, 32, 46);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`${club}  vs  ${opponent}`, 32, 66);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const meta = `${todayLabel()}    ${scoreLabel}  ${request.score}`;
  doc.text(meta, width - 32, 46, { align: "right" });

  let cursorY = 102;
  for (const table of request.tables) {
    doc.setTextColor(16, 36, 63);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(table.title, 32, cursorY);
    autoTable(doc, {
      startY: cursorY + 8,
      margin: { left: 32, right: 32, bottom: 36 },
      head: [table.columns],
      body: table.rows,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: table.columns.length > 16 ? 7 : 9,
        cellPadding: 3,
        textColor: [16, 36, 63],
        lineColor: [207, 216, 224],
        lineWidth: 0.4,
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: primary,
        textColor: inkFor(primary),
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { halign: "left" },
        1: { halign: "left" },
      },
      alternateRowStyles: { fillColor: [243, 246, 248] },
      didParseCell: (data) => {
        const last = table.rows.length - 1;
        if (table.emphasizeLastRow !== false && data.section === "body" && data.row.index === last) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = [232, 238, 243];
        }
        if (data.section === "body" && data.column.index > 1) data.cell.styles.halign = "right";
        if (data.section === "head" && data.column.index <= 1) data.cell.styles.halign = "left";
      },
    });
    const drawn = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (drawn?.finalY ?? cursorY + 40) + 22;
  }

  if (request.notes && request.notes.length > 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(16, 36, 63);
    for (const note of request.notes) {
      doc.text(note, 32, cursorY);
      cursorY += 14;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(75, 91, 106);
    doc.text("Impact Stats", 32, doc.internal.pageSize.getHeight() - 18);
    doc.text(`${page} / ${pages}`, width - 32, doc.internal.pageSize.getHeight() - 18, { align: "right" });
  }
  return doc;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function isDesktopBrowser(): boolean {
  if (typeof navigator === "undefined") return true;
  const ua = navigator.userAgent;
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) return false;
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return false;
  return true;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

function isStandaloneDisplay(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches;
}

export function shouldShareStatPdf(explicitShare = false): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  if (isDesktopBrowser()) return false;
  if (explicitShare) return true;
  return isIosDevice() && isStandaloneDisplay();
}

export interface SavePdfOptions {
  share?: boolean;
}

export async function saveStatPdf(
  request: PdfRequest,
  options: SavePdfOptions = {}
): Promise<"shared" | "downloaded"> {
  const filename = safePdfFilename(request.filename);
  const doc = buildStatPdf(request);
  const blob = doc.output("blob");
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };

  if (shouldShareStatPdf(options.share === true)) {
    const file = new File([blob], filename, { type: "application/pdf" });
    if (typeof nav.canShare !== "function" || nav.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Impact Stats", text: `${request.clubName} vs ${request.opponent}` });
        return "shared";
      } catch (error) {
        const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
        if (name === "AbortError") return "shared";
      }
    }
  }

  downloadBlob(blob, filename);
  return "downloaded";
}
