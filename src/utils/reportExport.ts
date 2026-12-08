import { jsPDF } from "jspdf";

export interface ReportExportPayload {
  title: string;
  subtitle: string;
  facilityName: string;
  plantManager: string;
  dateRangeLabel: string;
  summaryItems: Array<{ label: string; value: string }>;
  headers: string[];
  rows: Array<Array<string | number>>;
  filename: string;
}

export function exportReportCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.map(escapeCell).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportReportPdf(payload: ReportExportPayload): void {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const usableWidth = pageWidth - marginX * 2;

  const drawHeader = (isContinuation = false) => {
    doc.setFillColor(20, 43, 59); // #142B3B
    doc.rect(0, 0, pageWidth, 24, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(
      `FactoryFlow AI · ${payload.title}${isContinuation ? " (cont.)" : ""}`,
      marginX,
      11
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `${payload.facilityName} | Operations Lead: ${payload.plantManager} | Window: ${payload.dateRangeLabel}`,
      marginX,
      18
    );

    const generatedText = `Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
    doc.text(generatedText, pageWidth - marginX, 18, { align: "right" });
  };

  drawHeader(false);

  let y = 32;

  // Subtitle
  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(payload.subtitle, marginX, y);
  y += 7;

  // Summary strip
  if (payload.summaryItems.length > 0) {
    const count = Math.min(payload.summaryItems.length, 4);
    const boxGap = 4;
    const boxW = (usableWidth - boxGap * (count - 1)) / count;

    payload.summaryItems.slice(0, 4).forEach((item, idx) => {
      const bx = marginX + idx * (boxW + boxGap);
      doc.setFillColor(244, 246, 249);
      doc.setDrawColor(229, 233, 239);
      doc.rect(bx, y, boxW, 14, "FD");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, bx + 3, y + 5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(20, 43, 59);
      doc.text(String(item.value), bx + 3, y + 11);
    });
    y += 20;
  }

  // Table layout
  const colCount = Math.max(payload.headers.length, 1);
  const colW = usableWidth / colCount;

  const drawTableHeader = () => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, usableWidth, 8, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);

    payload.headers.forEach((h, i) => {
      const cellText = doc.splitTextToSize(String(h), colW - 3)[0] ?? "";
      doc.text(cellText, marginX + i * colW + 2, y + 5.5);
    });
    y += 8;
  };

  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);

  if (payload.rows.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text("No matching records in selected date window.", marginX + 2, y + 7);
  } else {
    payload.rows.forEach((row, rowIdx) => {
      const wrappedCells = row.map((cell) =>
        doc.splitTextToSize(String(cell ?? "—"), colW - 3)
      );
      const maxLines = Math.max(...wrappedCells.map((c) => c.length), 1);
      const rowH = Math.max(7, maxLines * 4 + 3);

      if (y + rowH > pageHeight - 14) {
        doc.addPage();
        drawHeader(true);
        y = 30;
        drawTableHeader();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
      }

      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, usableWidth, rowH, "F");
      }

      doc.setDrawColor(229, 233, 239);
      doc.line(marginX, y + rowH, marginX + usableWidth, y + rowH);

      doc.setTextColor(20, 43, 59);
      wrappedCells.forEach((lines, colIdx) => {
        doc.text(lines, marginX + colIdx * colW + 2, y + 4.5);
      });

      y += rowH;
    });
  }

  const outName = payload.filename.endsWith(".pdf")
    ? payload.filename
    : `${payload.filename}.pdf`;
  doc.save(outName);
}
