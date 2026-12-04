export interface PrintableGstInvoice {
  invoiceNumber: string
  orderId?: string
  issueDate: string
  status: string
  customerName: string
  customerEmail: string
  customerGstin?: string
  campaignName: string
  city?: string
  dimensions?: string
  durationDays?: number | string
  utr?: string
  subtotalDisplay: string
  gstDisplay: string
  totalDisplay: string
  totalNumeric?: number
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function numberToIndianWords(amount: number): string {
  const n = Math.round(amount)
  if (!Number.isFinite(n) || n <= 0) return 'Zero Rupees Only'

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ]
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  const twoDigits = (num: number): string => {
    if (num === 0) return ''
    if (num < 20) return ones[num]
    return `${tens[Math.floor(num / 10)]}${num % 10 ? ` ${ones[num % 10]}` : ''}`
  }

  const parts: string[] = []
  const crore = Math.floor(n / 10000000)
  const lakh = Math.floor((n % 10000000) / 100000)
  const thousand = Math.floor((n % 100000) / 1000)
  const hundred = Math.floor((n % 1000) / 100)
  const rest = n % 100

  if (crore) parts.push(`${twoDigits(crore)} Crore`)
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`)
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`)
  if (hundred) parts.push(`${ones[hundred]} Hundred`)
  if (rest) parts.push(twoDigits(rest))

  return `Rupees ${parts.join(' ')} Only`
}

export function buildGstInvoicePrintHtml(inv: PrintableGstInvoice): string {
  const numericTotal =
    inv.totalNumeric ??
    (Number(inv.totalDisplay.replace(/[^0-9.]/g, '')) || 0)
  const amountInWords = numberToIndianWords(numericTotal)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(inv.invoiceNumber)} — PixelWord Tax Invoice</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
    }
    .top-band {
      background: linear-gradient(135deg, #6C5FE6 0%, #4C3FBF 100%);
      color: #ffffff;
      padding: 24px 28px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .brand {
      font-size: 22px;
      font-weight: 900;
      letter-spacing: -0.4px;
    }
    .brand-sub {
      font-size: 11px;
      opacity: 0.88;
      margin-top: 4px;
      line-height: 1.5;
    }
    .inv-meta {
      text-align: right;
    }
    .inv-title {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      background: rgba(255,255,255,0.2);
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      margin-bottom: 8px;
    }
    .inv-num {
      font-family: 'Courier New', monospace;
      font-size: 15px;
      font-weight: 700;
    }
    .inv-date {
      font-size: 11px;
      opacity: 0.9;
      margin-top: 2px;
    }
    .body {
      padding: 26px 28px;
    }
    .parties {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      padding-bottom: 20px;
      border-bottom: 1px solid #e2e8f0;
    }
    .box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
    }
    .box-label {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 6px;
    }
    .box-main {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 3px;
    }
    .box-line {
      font-size: 11.5px;
      color: #475569;
      line-height: 1.5;
    }
    .mono {
      font-family: 'Courier New', monospace;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 22px;
    }
    th {
      text-align: left;
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      background: #f8fafc;
      padding: 10px 12px;
      border-top: 1px solid #e2e8f0;
      border-bottom: 1px solid #e2e8f0;
    }
    th.right, td.right {
      text-align: right;
    }
    td {
      padding: 14px 12px;
      font-size: 12.5px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .item-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 4px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 22px;
      margin-top: 22px;
      align-items: start;
    }
    .settlement {
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 10px;
      padding: 14px 16px;
      font-size: 11.5px;
      color: #166534;
      line-height: 1.6;
    }
    .totals {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
      background: #f8fafc;
    }
    .t-row {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      padding: 5px 0;
      color: #475569;
    }
    .t-grand {
      display: flex;
      justify-content: space-between;
      border-top: 2px solid #cbd5e1;
      margin-top: 8px;
      padding-top: 10px;
      font-size: 15px;
      font-weight: 800;
      color: #6C5FE6;
    }
    .words {
      margin-top: 14px;
      font-size: 11px;
      color: #475569;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 8px 12px;
    }
    .footer {
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-band">
      <div>
        <div class="brand">PixelWord</div>
        <div class="brand-sub">
          Operated by Rafim Media · Chennai, Tamil Nadu, India<br />
          Web: https://pixelword.in · Billing: billing@pixelword.in
        </div>
      </div>
      <div class="inv-meta">
        <div class="inv-title">Tax Invoice · ${esc(inv.status.toUpperCase())}</div>
        <div class="inv-num">${esc(inv.invoiceNumber)}</div>
        <div class="inv-date">Issued: ${esc(inv.issueDate)}</div>
        ${inv.orderId ? `<div class="inv-date mono">Order: ${esc(inv.orderId)}</div>` : ''}
      </div>
    </div>

    <div class="body">
      <div class="parties">
        <div class="box">
          <div class="box-label">Supplier Details</div>
          <div class="box-main">PixelWord (Rafim Media)</div>
          <div class="box-line">Chennai, Tamil Nadu, India</div>
          <div class="box-line">Email: billing@pixelword.in</div>
          <div class="box-line">Support: support@pixelword.in</div>
        </div>
        <div class="box">
          <div class="box-label">Billed To (Advertiser)</div>
          <div class="box-main">${esc(inv.customerName)}</div>
          <div class="box-line">${esc(inv.customerEmail)}</div>
          <div class="box-line">
            GSTIN (ITC): <strong class="mono">${esc(inv.customerGstin || 'Not Provided (B2C)')}</strong>
          </div>
          ${inv.city ? `<div class="box-line">Place of Supply: ${esc(inv.city)}, India</div>` : ''}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Description &amp; SAC</th>
            <th>Placement Details</th>
            <th class="right">Taxable Value</th>
            <th class="right">GST (18%)</th>
            <th class="right">Total (INR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>Digital Canvas Ad Placement</strong>
              <div class="item-sub mono">SAC Code: 998361</div>
            </td>
            <td>
              <strong>${esc(inv.campaignName)}</strong>
              <div class="item-sub">
                ${[
                  inv.city ? `${inv.city} Canvas` : '',
                  inv.dimensions || '',
                  inv.durationDays ? `${inv.durationDays} Days` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Interactive Digital Canvas Slot'}
              </div>
            </td>
            <td class="right mono">${esc(inv.subtotalDisplay)}</td>
            <td class="right mono">${esc(inv.gstDisplay)}</td>
            <td class="right mono"><strong>${esc(inv.totalDisplay)}</strong></td>
          </tr>
        </tbody>
      </table>

      <div class="summary-grid">
        <div class="settlement">
          <strong>Payment Settlement Confirmed</strong><br />
          Mode: Direct NPCI UPI Transfer (rafimmedia-1@oksbi)<br />
          ${inv.utr ? `12-Digit UTR / Reference: <strong class="mono">${esc(inv.utr)}</strong><br />` : ''}
          Status: <strong>${esc(inv.status.toUpperCase())}</strong>
        </div>

        <div class="totals">
          <div class="t-row">
            <span>Taxable Subtotal</span>
            <span class="mono">${esc(inv.subtotalDisplay)}</span>
          </div>
          <div class="t-row">
            <span>GST @ 18%</span>
            <span class="mono">${esc(inv.gstDisplay)}</span>
          </div>
          <div class="t-grand">
            <span>Total Paid</span>
            <span class="mono">${esc(inv.totalDisplay)}</span>
          </div>
        </div>
      </div>

      <div class="words">
        <strong>Amount in Words:</strong> ${esc(amountInWords)}
      </div>

      <div class="footer">
        <span>This is a computer-generated GST Tax Invoice; no physical signature required.</span>
        <span>Queries: billing@pixelword.in</span>
      </div>
    </div>
  </div>
</body>
</html>`
}

export function printGstInvoicePdf(inv: PrintableGstInvoice): void {
  if (typeof document === 'undefined') return
  const html = buildGstInvoicePrintHtml(inv)
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.setAttribute('aria-hidden', 'true')
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe)
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe)
      }, 1500)
    }
  }

  if (doc.readyState === 'complete') {
    setTimeout(triggerPrint, 120)
  } else {
    iframe.onload = () => setTimeout(triggerPrint, 120)
  }
}
