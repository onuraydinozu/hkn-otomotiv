"use client";

/**
 * HKN OTOMOTİV - KURUMSAL BASKI, PDF VE EXCEL DIŞA AKTARIM MOTORU
 * 
 * Bu yardımcı kütüphane:
 * 1. Tarayıcıların popup engelleyicilerine takılmadan ve harici Google/boş sekme açmadan
 *    doğrudan gizli <iframe> üzerinden %100 temiz, A4 formatında profesyonel döküm/PDF çıktısı alır.
 * 2. Excel dosyalarını sahte .csv yerine gerçek Microsoft Excel (.xlsx) formatında oluşturur.
 */

export interface PrintDocumentOptions {
    title: string;
    subtitle?: string;
    date?: string;
    badge?: string;
    companyName?: string;
    metaInfo?: Array<{ label: string; value: string }>;
    summaryCards?: Array<{ label: string; value: string; color?: string }>;
    headers: string[];
    rows: Array<Array<string | number>>;
    footnote?: string;
    customHtml?: string;
    orientation?: "portrait" | "landscape";
}

/**
 * Temiz ve izole A4 / PDF yazdırma motoru
 * Asla 'window.open' veya yeni Google sekmesi açmaz. Gizli bir iframe kullanarak
 * doğrudan kullanıcının yazdırma ve "PDF Olarak Kaydet" penceresini açar.
 */
export function printDocument(opts: PrintDocumentOptions): void {
    if (typeof window === "undefined") return;

    const company = opts.companyName || "HKN OTOMOTİV YEDEK PARÇA SAN. VE TİC.";
    const dateStr = opts.date || new Date().toLocaleString("tr-TR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
    const orientation = opts.orientation || "portrait";

    // 1. Varsa eski yazdırma iframe'ini temizle
    const oldFrame = document.getElementById("hkn-print-frame");
    if (oldFrame) {
        oldFrame.remove();
    }

    // 2. Gizli iframe oluştur
    const iframe = document.createElement("iframe");
    iframe.id = "hkn-print-frame";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.style.zIndex = "-9999";
    document.body.appendChild(iframe);

    // 3. HTML içeriğini hazırla
    const rowsHtml = opts.rows
        .map(
            (row, idx) => `
        <tr style="background-color: ${idx % 2 === 0 ? "#ffffff" : "#f8fafc"};">
          <td style="padding: 8px 10px; font-size: 11px; color: #ea580c; font-weight: 800; border-bottom: 1px solid #e2e8f0; width: 36px; text-align: center;">${idx + 1}</td>
          ${row
                    .map(
                        (cell) => {
                            const val = cell !== null && cell !== undefined ? String(cell) : "-";
                            let cellStyle = "padding: 8px 10px; font-size: 11px; color: #1e293b; border-bottom: 1px solid #e2e8f0;";
                            if (val.includes("₺")) {
                                if (val.startsWith("-") || val.toLowerCase().includes("borç") || val.toLowerCase().includes("masraf") || val.toLowerCase().includes("ödeme")) {
                                    cellStyle += " font-weight: 800; color: #dc2626; font-family: monospace;";
                                } else if (val.startsWith("+") || val.toLowerCase().includes("tahsilat") || val.toLowerCase().includes("alacak")) {
                                    cellStyle += " font-weight: 800; color: #16a34a; font-family: monospace;";
                                } else {
                                    cellStyle += " font-weight: 800; color: #0f172a; font-family: monospace;";
                                }
                            } else if (val === "Tahsilat" || val === "GİRİŞ" || val === "Dükkanda (Çalışıyor)") {
                                cellStyle += " font-weight: 800; color: #16a34a;";
                            } else if (val === "Masraf" || val === "Tedarikçi Ödemesi" || val === "ÇIKIŞ" || val === "Çıkış Yapmış") {
                                cellStyle += " font-weight: 800; color: #dc2626;";
                            }
                            return `<td style="${cellStyle}">${val}</td>`;
                        }
                    )
                    .join("")}
        </tr>
      `
        )
        .join("");

    const metaHtml = opts.metaInfo
        ? `
      <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 14px; padding: 10px 14px; background: #fff7ed; border: 1.5px solid #fed7aa; border-left: 4px solid #ea580c; border-radius: 8px; font-size: 11px;">
        ${opts.metaInfo
            .map(
                (m) => `
          <div><strong style="color: #9a3412;">${m.label}:</strong> <span style="color: #0f172a; font-weight: 700;">${m.value}</span></div>
        `
            )
            .join("")}
      </div>
    `
        : "";

    const summaryCardsHtml = opts.summaryCards
        ? `
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 16px;">
        ${opts.summaryCards
            .map(
                (c) => {
                    const cardColor = c.color || "#ea580c";
                    return `
          <div style="padding: 10px 14px; background: #ffffff; border: 1.5px solid ${cardColor}; border-left: 5px solid ${cardColor}; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <div style="font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 800; letter-spacing: 0.5px;">${c.label}</div>
            <div style="font-size: 17px; font-weight: 900; color: ${cardColor}; margin-top: 3px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace;">${c.value}</div>
          </div>
        `;
                }
            )
            .join("")}
      </div>
    `
        : "";

    const htmlContent = `
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="utf-8">
      <title>${opts.title} - ${company}</title>
      <style>
        @page {
          size: A4 ${orientation};
          margin: 10mm 12mm 12mm 12mm;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #0f172a;
          background: #ffffff;
          margin: 0;
          padding: 16px;
          font-size: 12px;
          line-height: 1.4;
        }
        .accent-stripe {
          height: 4px;
          background: linear-gradient(90deg, #ea580c 0%, #f97316 45%, #0284c7 100%);
          border-radius: 2px;
          margin-bottom: 12px;
        }
        .header-bar {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2px solid #e2e8f0;
          padding-bottom: 12px;
          margin-bottom: 14px;
        }
        .logo-title {
          font-size: 18px;
          font-weight: 900;
          letter-spacing: -0.5px;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .logo-badge {
          background: #fff7ed;
          color: #ea580c;
          border: 1px solid #fed7aa;
          font-size: 10px;
          padding: 2px 7px;
          border-radius: 4px;
          font-weight: 800;
          letter-spacing: 0.5px;
        }
        .doc-title {
          font-size: 16px;
          font-weight: 900;
          color: #0f172a;
          margin-top: 4px;
        }
        .doc-subtitle {
          font-size: 11px;
          color: #64748b;
          font-weight: 600;
          margin-top: 1px;
        }
        .doc-meta {
          text-align: right;
          font-size: 10px;
          color: #475569;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 16px;
        }
        th {
          background: #1e293b !important;
          color: #ffffff !important;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          padding: 9px 10px;
          text-align: left;
          border: 1px solid #1e293b;
          border-bottom: 2.5px solid #ea580c !important;
        }
        .footer-bar {
          margin-top: 20px;
          padding-top: 10px;
          border-top: 1.5px solid #ea580c;
          display: flex;
          justify-content: space-between;
          font-size: 10px;
          color: #64748b;
        }
      </style>
    </head>
    <body>
      <div class="accent-stripe"></div>
      <div class="header-bar">
        <div>
          <div class="logo-title">
            <span style="color: #ea580c;">HKN</span> <span style="color: #0f172a;">OTOMOTİV</span>
            <span class="logo-badge">KURUMSAL ERP</span>
          </div>
          <div class="doc-title">${opts.title}</div>
          ${opts.subtitle ? `<div class="doc-subtitle">${opts.subtitle}</div>` : ""}
        </div>
        <div class="doc-meta">
          <div><strong style="color: #0f172a;">Düzenleme Tarihi:</strong> <span style="color: #475569;">${dateStr}</span></div>
          <div><strong style="color: #0f172a;">Belge Türü:</strong> <span style="color: #475569;">Resmi Sistem Raporu</span></div>
          ${opts.badge ? `<div style="margin-top: 5px; display: inline-block; padding: 3px 8px; background: #fff7ed; color: #c2410c; border: 1.5px solid #ea580c; font-weight: 800; border-radius: 6px; font-size: 10px; letter-spacing: 0.5px;">${opts.badge}</div>` : ""}
        </div>
      </div>

      ${metaHtml}
      ${summaryCardsHtml}

      ${opts.customHtml || ""}

      ${opts.rows.length > 0
            ? `
        <table>
          <thead>
            <tr>
              <th style="width: 36px; text-align: center;">#</th>
              ${opts.headers.map((h) => `<th>${h}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      `
            : '<div style="padding: 20px; text-align: center; color: #64748b; background: #f8fafc; border-radius: 6px;">Listelenecek kayıt bulunamadı.</div>'
        }

      <div class="footer-bar">
        <div><strong style="color: #ea580c;">HKN Otomotiv</strong> • ${opts.footnote || "ERP Bilgi Sistemi Resmi Elektronik Dökümüdür."}</div>
        <div>Toplam Kayıt: <strong style="color: #0f172a;">${opts.rows.length} Adet</strong></div>
      </div>
    </body>
    </html>
  `;

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc) {
        console.error("Yazdırma motoru başlatılamadı.");
        return;
    }

    frameDoc.open();
    frameDoc.write(htmlContent);
    frameDoc.close();

    // Sayfa ve fontlar yerleştikten sonra izole yazdırmayı tetikle
    setTimeout(() => {
        try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
        } catch (e) {
            console.error("Yazdırma tetikleme hatası:", e);
        } finally {
            // İşi bitince iframe'i temizle
            setTimeout(() => {
                iframe.remove();
            }, 3000);
        }
    }, 450);
}

export interface ExcelExportOptions {
    filename: string;
    sheetName?: string;
    headers: string[];
    rows: Array<Array<string | number | boolean | null | undefined>>;
    columnWidths?: number[];
    additionalSheets?: Array<{
        name: string;
        headers: string[];
        rows: Array<Array<string | number | boolean | null | undefined>>;
    }>;
}

/**
 * Gerçek Microsoft Excel (.xlsx) dosyası oluşturur ve doğrudan indirir.
 * Bozuk .csv veya noktalı virgül hataları içermez.
 */
export async function exportToExcel(opts: ExcelExportOptions): Promise<void> {
    try {
        const XLSX = await import("xlsx");
        const wb = XLSX.utils.book_new();

        // 1. Ana sayfayı oluştur
        const wsData = [opts.headers, ...opts.rows];
        const ws = XLSX.utils.aoa_to_sheet(wsData);

        // Sütun genişliklerini ayarla
        if (opts.columnWidths && opts.columnWidths.length > 0) {
            ws["!cols"] = opts.columnWidths.map((wch) => ({ wch }));
        } else {
            // Otomatik sütun genişliği hesapla
            const colWidths = opts.headers.map((h, colIdx) => {
                let maxLen = String(h).length;
                for (const row of opts.rows) {
                    const val = row[colIdx];
                    if (val !== undefined && val !== null) {
                        maxLen = Math.max(maxLen, String(val).length);
                    }
                }
                return Math.min(Math.max(maxLen + 3, 10), 45);
            });
            ws["!cols"] = colWidths.map((wch) => ({ wch }));
        }

        XLSX.utils.book_append_sheet(wb, ws, opts.sheetName || "Rapor");

        // 2. Varsa ek çalışma sayfalarını ekle
        if (opts.additionalSheets && opts.additionalSheets.length > 0) {
            for (const addSheet of opts.additionalSheets) {
                const addData = [addSheet.headers, ...addSheet.rows];
                const addWs = XLSX.utils.aoa_to_sheet(addData);
                XLSX.utils.book_append_sheet(wb, addWs, addSheet.name);
            }
        }

        // 3. Güvenli ArrayBuffer -> Blob -> Download dönüşümü (Tüm tarayıcılarda hatasız)
        const wbOut = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        const blob = new Blob([wbOut], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8",
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        const cleanName = opts.filename.endsWith(".xlsx") ? opts.filename : `${opts.filename}.xlsx`;
        link.setAttribute("download", cleanName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) {
        console.error("Excel dışa aktarım hatası:", error);
        throw error;
    }
}
