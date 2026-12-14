import { previewAuthorizationHeaders } from '@/lib/session'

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

export async function downloadGstInvoicePdf(params: {
  invoiceNumber?: string
  campaignId?: string | number
  paymentId?: string | number
  fallbackInvoice?: PrintableGstInvoice
}): Promise<void> {
  if (typeof window === 'undefined') return

  const query = new URLSearchParams()
  if (params.invoiceNumber) query.set('invoiceNumber', params.invoiceNumber)
  if (params.campaignId !== undefined && params.campaignId !== null) {
    query.set('campaignId', String(params.campaignId))
  }
  if (params.paymentId !== undefined && params.paymentId !== null) {
    query.set('paymentId', String(params.paymentId))
  }

  try {
    const res = await fetch(`/api/invoices/pdf?${query.toString()}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: previewAuthorizationHeaders(),
    })

    if (!res.ok) {
      throw new Error('Server PDF generation failed')
    }

    const blob = await res.blob()
    const blobUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const filenameBase =
      params.invoiceNumber || (params.campaignId ? `PixelWord-Campaign-${params.campaignId}` : 'PixelWord-Invoice')
    link.href = blobUrl
    link.download = `${filenameBase.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2500)
  } catch (err) {
    if (params.fallbackInvoice) {
      printGstInvoicePdf(params.fallbackInvoice)
      return
    }
    throw err
  }
}

export function buildGstInvoicePrintHtml(inv: PrintableGstInvoice): string {
  const numericTotal =
    inv.totalNumeric ?? (Number(inv.totalDisplay.replace(/[^0-9.]/g, '')) || 0)
  const amountInWords = numberToIndianWords(numericTotal)
  const logoSrc =
    typeof window !== 'undefined'
      ? `${window.location.origin}/pixelword-logo.png`
      : 'https://pixelword.in/pixelword-logo.png'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(inv.invoiceNumber)} — PixelWord Tax Invoice</title>
  <style>
    @page { size: A4; margin: 12mm; }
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
      background: #ffffff;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
    }
    .logo-wrap img {
      height: 36px;
      width: auto;
      object-fit: contain;
    }
    .seller-info {
      text-align: right;
      font-size: 11.5px;
      color: #64748b;
      line-height: 1.5;
    }
    .seller-info strong {
      color: #1c1c24;
      font-size: 13px;
      display: block;
    }
    .split-banner {
      display: grid;
      grid-template-columns: 1.6fr 1fr;
      margin-bottom: 28px;
      border-radius: 4px;
      overflow: hidden;
    }
    .banner-left {
      background: #6C5FE6;
      color: #ffffff;
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .banner-left h1 {
      margin: 0;
      font-size: 21px;
      font-weight: 800;
      letter-spacing: -0.3px;
    }
    .banner-left .sub {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      opacity: 0.85;
      margin-top: 4px;
    }
    .banner-right {
      background: #1C1C24;
      color: #ffffff;
      padding: 16px 20px;
      font-size: 11px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 6px;
    }
    .meta-line {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .meta-label { color: #cbd5e1; }
    .meta-val { font-weight: 700; text-align: right; font-family: 'Courier New', monospace; }
    .meta-status { color: #34d399; font-weight: 800; }
    .parties {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 28px;
      margin-bottom: 28px;
    }
    .party-col {
      padding-left: 14px;
      border-left: 2.5px solid #e2e8f0;
      font-size: 12px;
      color: #475569;
      line-height: 1.55;
    }
    .party-col.primary {
      border-left-color: #6C5FE6;
    }
    .party-label {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 4px;
    }
    .party-title {
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 2px;
    }
    .mono { font-family: 'Courier New', monospace; }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th {
      background: #1C1C24;
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      padding: 10px 14px;
      text-align: left;
    }
    th.right, td.right { text-align: right; }
    td {
      padding: 14px;
      font-size: 12px;
      vertical-align: top;
      border-bottom: 1px solid #e2e8f0;
    }
    tr.striped td { background: #F4F6FB; }
    .item-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 4px;
    }
    .bottom-grid {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 24px;
      margin-top: 18px;
      align-items: start;
    }
    .words-box {
      background: #F4F6FB;
      border: 1px solid #e2e8f0;
      padding: 12px 14px;
      font-size: 11px;
      color: #475569;
      line-height: 1.5;
    }
    .words-badge {
      font-size: 10px;
      font-weight: 800;
      color: #00A882;
      letter-spacing: 0.06em;
      margin-bottom: 4px;
    }
    .totals-table {
      width: 100%;
      border-collapse: collapse;
    }
    .totals-table td {
      padding: 8px 12px;
      border-bottom: none;
      font-size: 12px;
    }
    .totals-table td.lbl {
      text-align: right;
      color: #475569;
      background: #ffffff;
    }
    .totals-table td.val {
      text-align: right;
      background: #F4F6FB;
      font-weight: 600;
      width: 130px;
    }
    .totals-table tr.grand td.lbl {
      font-weight: 800;
      color: #1C1C24;
      font-size: 13.5px;
    }
    .totals-table tr.grand td.val {
      background: #EDF0F8;
      border-left: 3px solid #6C5FE6;
      color: #6C5FE6;
      font-weight: 800;
      font-size: 14px;
    }
    .footer {
      margin-top: 48px;
      padding-top: 20px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
    }
    .footer h2 {
      margin: 0 0 6px 0;
      font-size: 16px;
      font-weight: 800;
      color: #1C1C24;
    }
    .footer p {
      margin: 0;
      font-size: 11.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header-row">
      <div class="logo-wrap">
        <img src="${esc(logoSrc)}" alt="PixelWord" />
      </div>
      <div class="seller-info">
        <strong>PixelWord</strong>
        Digital Canvas Advertising Platform<br />
        India · https://pixelword.in<br />
        founder@pixelword.in
      </div>
    </div>

    <div class="split-banner">
      <div class="banner-left">
        <h1>INVOICE #${esc(inv.invoiceNumber)}</h1>
        <div class="sub">18% GST Tax Invoice · SAC 998361</div>
      </div>
      <div class="banner-right">
        <div class="meta-line">
          <span class="meta-label">Order</span>
          <span class="meta-val">${esc(inv.orderId || inv.invoiceNumber)}</span>
        </div>
        <div class="meta-line">
          <span class="meta-label">Date</span>
          <span class="meta-val">${esc(inv.issueDate)}</span>
        </div>
        <div class="meta-line">
          <span class="meta-label">Status</span>
          <span class="meta-status">${esc(inv.status.toUpperCase())}</span>
        </div>
      </div>
    </div>

    <div class="parties">
      <div class="party-col primary">
        <div class="party-label">Billed To (Advertiser)</div>
        <div class="party-title">${esc(inv.customerName)}</div>
        <div>${esc(inv.customerEmail)}</div>
        <div>GSTIN (ITC): <strong class="mono">${esc(inv.customerGstin || 'Not Provided (B2C)')}</strong></div>
        ${inv.city ? `<div>Place of Supply: ${esc(inv.city)}, India</div>` : ''}
      </div>
      <div class="party-col">
        <div class="party-title">Placement Canvas</div>
        <div style="margin-bottom: 10px;">PixelWord Live Canvas — ${esc(inv.city || 'India')}</div>
        <div class="party-title">Payment Method</div>
        <div>Razorpay (UPI / Card / NetBanking)</div>
        ${inv.utr ? `<div class="mono" style="color:#6C5FE6;font-size:11px;font-weight:700;margin-top:2px;">Ref: ${esc(inv.utr)}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Items</th>
          <th>Duration / Qty</th>
          <th class="right">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        <tr class="striped">
          <td>
            <strong>${esc(inv.campaignName)} — Digital Canvas Ad Placement</strong>
            <div class="item-sub">
              ${[
                inv.city ? `City: ${esc(inv.city)}` : '',
                inv.dimensions ? `Size: ${esc(inv.dimensions)}` : '',
                'SAC: 998361',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </td>
          <td>${esc(inv.durationDays ? `${inv.durationDays} Day(s)` : '1 Booking')}</td>
          <td class="right mono"><strong>${esc(inv.subtotalDisplay)}</strong></td>
        </tr>
        <tr>
          <td>
            <strong>Goods &amp; Services Tax (GST @ 18%)</strong>
            <div class="item-sub">Statutory Indian GST on Digital Advertising Services (SAC 998361)</div>
          </td>
          <td>18%</td>
          <td class="right mono"><strong>${esc(inv.gstDisplay)}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="bottom-grid">
      <div class="words-box">
        <div class="words-badge">PAYMENT VERIFIED · RAZORPAY</div>
        <strong>Amount in Words:</strong><br />
        ${esc(amountInWords)}
      </div>
      <table class="totals-table">
        <tr>
          <td class="lbl">Taxable Subtotal</td>
          <td class="val mono">${esc(inv.subtotalDisplay)}</td>
        </tr>
        <tr>
          <td class="lbl">GST (18%)</td>
          <td class="val mono" style="background:#fff;">${esc(inv.gstDisplay)}</td>
        </tr>
        <tr class="grand">
          <td class="lbl">Grand Total</td>
          <td class="val mono">${esc(inv.totalDisplay)}</td>
        </tr>
      </table>
    </div>

    <div class="footer">
      <h2>THANK YOU FOR YOUR ORDER!</h2>
      <p>If you have questions about your invoice, email us at founder@pixelword.in · https://pixelword.in</p>
      <p style="font-size:10px;margin-top:6px;">This is a computer-generated GST Tax Invoice; no physical signature required.</p>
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
