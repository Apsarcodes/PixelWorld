import fs from 'fs'
import path from 'path'
import { PDFDocument, rgb, type PDFFont, type PDFImage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'

export interface GstInvoicePdfData {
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
  subtotalNumeric: number
  gstNumeric: number
  totalNumeric: number
}

let cachedRegularFont: Uint8Array | null = null
let cachedBoldFont: Uint8Array | null = null
let cachedLogoPng: Uint8Array | null = null

function readFileSafe(absPath: string): Uint8Array | null {
  try {
    if (fs.existsSync(absPath)) {
      return new Uint8Array(fs.readFileSync(absPath))
    }
  } catch {
    // Fallback gracefully
  }
  return null
}

function getAssets() {
  if (!cachedRegularFont) {
    cachedRegularFont = readFileSafe(
      path.join(process.cwd(), 'src', 'assets', 'fonts', 'Inter-Regular.ttf'),
    )
  }
  if (!cachedBoldFont) {
    cachedBoldFont = readFileSafe(
      path.join(process.cwd(), 'src', 'assets', 'fonts', 'Inter-Bold.ttf'),
    )
  }
  if (!cachedLogoPng) {
    cachedLogoPng = readFileSafe(path.join(process.cwd(), 'public', 'pixelword-logo.png'))
  }
  return {
    regularFontBytes: cachedRegularFont,
    boldFontBytes: cachedBoldFont,
    logoPngBytes: cachedLogoPng,
  }
}

function formatInr(amount: number, useRupeeGlyph = true): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0
  const formatted = num.toLocaleString('en-IN')
  return useRupeeGlyph ? `₹${formatted}.00` : `INR ${formatted}.00`
}

export function numberToIndianWords(amount: number): string {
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

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const words = clean.split(' ')
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      // Hard-split oversized tokens (like long order IDs or URLs)
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let slice = ''
        for (const ch of word) {
          if (font.widthOfTextAtSize(slice + ch, size) <= maxWidth) {
            slice += ch
          } else {
            if (slice) lines.push(slice)
            slice = ch
          }
        }
        current = slice
      } else {
        current = word
      }
    }
  }
  if (current) lines.push(current)
  return lines
}

function drawRightText(
  page: any,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>,
) {
  const width = font.widthOfTextAtSize(text, size)
  page.drawText(text, {
    x: rightX - width,
    y,
    size,
    font,
    color,
  })
}

export async function generateGstInvoicePdfBuffer(inv: GstInvoicePdfData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(`${inv.invoiceNumber} — PixelWord Tax Invoice`)
  pdfDoc.setAuthor('PixelWord (pixelword.in)')
  pdfDoc.setSubject(`GST Tax Invoice ${inv.invoiceNumber}`)
  pdfDoc.setCreator('PixelWord Billing Engine')

  const { regularFontBytes, boldFontBytes, logoPngBytes } = getAssets()

  let fontRegular: PDFFont
  let fontBold: PDFFont
  let hasRupeeGlyph = false

  if (regularFontBytes && boldFontBytes) {
    pdfDoc.registerFontkit(fontkit)
    fontRegular = await pdfDoc.embedFont(regularFontBytes, { subset: true })
    fontBold = await pdfDoc.embedFont(boldFontBytes, { subset: true })
    hasRupeeGlyph = true
  } else {
    const { StandardFonts } = await import('pdf-lib')
    fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica)
    fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  }

  let logoImage: PDFImage | null = null
  if (logoPngBytes) {
    try {
      logoImage = await pdfDoc.embedPng(logoPngBytes)
    } catch {
      logoImage = null
    }
  }

  // A4 dimensions (595.28 x 841.89 pt)
  const PAGE_W = 595.28
  const PAGE_H = 841.89
  const MARGIN = 42
  const CONTENT_W = PAGE_W - MARGIN * 2
  const RIGHT_X = PAGE_W - MARGIN

  const page = pdfDoc.addPage([PAGE_W, PAGE_H])

  // PixelWord App UI Color Palette
  const C_PRIMARY = rgb(108 / 255, 95 / 255, 230 / 255) // #6C5FE6
  const C_DARK = rgb(28 / 255, 28 / 255, 36 / 255) // #1C1C24
  const C_TEXT = rgb(15 / 255, 23 / 255, 42 / 255) // #0F172A
  const C_MUTED = rgb(100 / 255, 116 / 255, 139 / 255) // #64748B
  const C_BODY = rgb(71 / 255, 85 / 255, 105 / 255) // #475569
  const C_TEAL = rgb(0 / 255, 168 / 255, 130 / 255) // #00A882
  const C_TEAL_LIGHT = rgb(52 / 255, 211 / 255, 153 / 255) // #34D399
  const C_ROW_ALT = rgb(244 / 255, 246 / 255, 251 / 255) // #F4F6FB
  const C_GRAND_BG = rgb(237 / 255, 240 / 255, 248 / 255) // #EDF0F8
  const C_BORDER = rgb(226 / 255, 232 / 255, 240 / 255) // #E2E8F0
  const C_WHITE = rgb(1, 1, 1)
  const C_WHITE_MUTED = rgb(203 / 255, 213 / 255, 225 / 255)

  // Clean white sheet background
  page.drawRectangle({
    x: 0,
    y: 0,
    width: PAGE_W,
    height: PAGE_H,
    color: C_WHITE,
  })

  // ── 1. TOP HEADER: Logo (Left) & Seller Details (Right) ───────────────────
  const headerTopY = PAGE_H - 46
  if (logoImage) {
    const dims = logoImage.scaleToFit(175, 34)
    page.drawImage(logoImage, {
      x: MARGIN,
      y: headerTopY - dims.height + 6,
      width: dims.width,
      height: dims.height,
    })
  } else {
    page.drawText('PixelWord', {
      x: MARGIN,
      y: headerTopY - 16,
      size: 20,
      font: fontBold,
      color: C_DARK,
    })
  }

  drawRightText(page, 'PixelWord', RIGHT_X, headerTopY - 2, fontBold, 10.5, C_DARK)
  drawRightText(page, 'Digital Canvas Advertising Platform', RIGHT_X, headerTopY - 15, fontRegular, 8.8, C_MUTED)
  drawRightText(page, 'India · https://pixelword.in', RIGHT_X, headerTopY - 27, fontRegular, 8.8, C_MUTED)
  drawRightText(page, 'founder@pixelword.in', RIGHT_X, headerTopY - 39, fontRegular, 8.8, C_MUTED)

  // ── 2. SPLIT INVOICE BANNER (ForceStore Layout in PixelWord UI Colors) ───
  const bannerH = 60
  const bannerY = headerTopY - 56 - bannerH
  const leftBannerW = CONTENT_W * 0.62
  const rightBannerW = CONTENT_W - leftBannerW

  // Left vibrant PixelWord Purple block
  page.drawRectangle({
    x: MARGIN,
    y: bannerY,
    width: leftBannerW,
    height: bannerH,
    color: C_PRIMARY,
  })

  // Right dark slate metadata block
  page.drawRectangle({
    x: MARGIN + leftBannerW,
    y: bannerY,
    width: rightBannerW,
    height: bannerH,
    color: C_DARK,
  })

  page.drawText(`INVOICE #${inv.invoiceNumber}`, {
    x: MARGIN + 18,
    y: bannerY + 25,
    size: 15.5,
    font: fontBold,
    color: C_WHITE,
  })
  page.drawText('18% GST TAX INVOICE · SAC 998361', {
    x: MARGIN + 18,
    y: bannerY + 11,
    size: 7.5,
    font: fontBold,
    color: C_WHITE_MUTED,
  })

  const metaLeftX = MARGIN + leftBannerW + 14
  const metaRightX = RIGHT_X - 14
  const cleanOrderId = inv.orderId ? inv.orderId.slice(0, 22) : inv.invoiceNumber

  page.drawText('Order', { x: metaLeftX, y: bannerY + 41, size: 8, font: fontRegular, color: C_WHITE_MUTED })
  drawRightText(page, cleanOrderId, metaRightX, bannerY + 41, fontBold, 8.3, C_WHITE)

  page.drawText('Date', { x: metaLeftX, y: bannerY + 26, size: 8, font: fontRegular, color: C_WHITE_MUTED })
  drawRightText(page, inv.issueDate || 'Recent', metaRightX, bannerY + 26, fontBold, 8.3, C_WHITE)

  page.drawText('Status', { x: metaLeftX, y: bannerY + 11, size: 8, font: fontRegular, color: C_WHITE_MUTED })
  drawRightText(
    page,
    (inv.status || 'PAID').toUpperCase(),
    metaRightX,
    bannerY + 11,
    fontBold,
    8.5,
    C_TEAL_LIGHT,
  )

  // ── 3. CUSTOMER & PAYMENT DETAILS TWO-COLUMN BLOCK ────────────────────────
  const infoTopY = bannerY - 26
  const leftColX = MARGIN + 10
  const rightColX = MARGIN + CONTENT_W * 0.56 + 10

  // Vertical accent bars matching reference design
  page.drawRectangle({
    x: MARGIN,
    y: infoTopY - 70,
    width: 2.5,
    height: 76,
    color: C_PRIMARY,
  })
  page.drawRectangle({
    x: MARGIN + CONTENT_W * 0.56,
    y: infoTopY - 70,
    width: 2,
    height: 76,
    color: C_BORDER,
  })

  // Left: Billed To
  page.drawText('BILLED TO (ADVERTISER)', { x: leftColX, y: infoTopY, size: 7.5, font: fontBold, color: C_MUTED })
  let ly = infoTopY - 15
  const custNameLines = wrapText(inv.customerName || 'Advertiser', fontBold, 10, 220)
  for (const line of custNameLines.slice(0, 2)) {
    page.drawText(line, { x: leftColX, y: ly, size: 10, font: fontBold, color: C_TEXT })
    ly -= 13
  }
  const emailLines = wrapText(inv.customerEmail || '', fontRegular, 9, 220)
  for (const line of emailLines.slice(0, 1)) {
    page.drawText(line, { x: leftColX, y: ly, size: 9, font: fontRegular, color: C_BODY })
    ly -= 13
  }
  page.drawText(`GSTIN (ITC): ${inv.customerGstin || 'Not Provided (B2C)'}`, {
    x: leftColX,
    y: ly,
    size: 8.8,
    font: inv.customerGstin ? fontBold : fontRegular,
    color: inv.customerGstin ? C_TEXT : C_BODY,
  })
  ly -= 13
  if (inv.city) {
    page.drawText(`Place of Supply: ${inv.city}, India`, {
      x: leftColX,
      y: ly,
      size: 8.8,
      font: fontRegular,
      color: C_BODY,
    })
  }

  // Right: Placement & Payment Method
  page.drawText('Placement Canvas', { x: rightColX, y: infoTopY, size: 9, font: fontBold, color: C_DARK })
  page.drawText(`PixelWord Live Canvas — ${inv.city || 'India'}`, {
    x: rightColX,
    y: infoTopY - 13,
    size: 9,
    font: fontRegular,
    color: C_BODY,
  })

  page.drawText('Payment Method', { x: rightColX, y: infoTopY - 36, size: 9, font: fontBold, color: C_DARK })
  page.drawText('Razorpay (UPI / Card / NetBanking)', {
    x: rightColX,
    y: infoTopY - 49,
    size: 9,
    font: fontRegular,
    color: C_BODY,
  })
  if (inv.utr) {
    const refLines = wrapText(`Ref: ${inv.utr}`, fontBold, 8.5, 200)
    page.drawText(refLines[0] || '', {
      x: rightColX,
      y: infoTopY - 62,
      size: 8.5,
      font: fontBold,
      color: C_PRIMARY,
    })
  }

  // ── 4. STRIPED ITEMS TABLE ────────────────────────────────────────────────
  const tableTopY = infoTopY - 96
  const thHeight = 26

  // Dark Slate Header Bar
  page.drawRectangle({
    x: MARGIN,
    y: tableTopY - thHeight,
    width: CONTENT_W,
    height: thHeight,
    color: C_DARK,
  })

  page.drawText('Items', { x: MARGIN + 12, y: tableTopY - 17, size: 9, font: fontBold, color: C_WHITE })
  page.drawText('Duration / Qty', { x: MARGIN + 315, y: tableTopY - 17, size: 9, font: fontBold, color: C_WHITE })
  drawRightText(page, 'Subtotal', RIGHT_X - 12, tableTopY - 17, fontBold, 9, C_WHITE)

  // Item 1: Digital Ad Placement
  const campLines = wrapText(`${inv.campaignName || 'Digital Canvas Ad'} — Ad Space Rental`, fontBold, 9.8, 275)
  const specSummary = [
    inv.city ? `City: ${inv.city}` : '',
    inv.dimensions ? `Size: ${inv.dimensions}` : '',
    'SAC: 998361',
  ]
    .filter(Boolean)
    .join('  ·  ')
  const specLines = wrapText(specSummary, fontRegular, 8.5, 275)

  const row1H = Math.max(54, 20 + campLines.length * 13 + specLines.length * 12)
  const row1Y = tableTopY - thHeight - row1H

  page.drawRectangle({
    x: MARGIN,
    y: row1Y,
    width: CONTENT_W,
    height: row1H,
    color: C_ROW_ALT,
  })

  let ry = tableTopY - thHeight - 17
  for (const line of campLines.slice(0, 2)) {
    page.drawText(line, { x: MARGIN + 12, y: ry, size: 9.8, font: fontBold, color: C_TEXT })
    ry -= 13
  }
  for (const line of specLines.slice(0, 2)) {
    page.drawText(line, { x: MARGIN + 12, y: ry, size: 8.5, font: fontRegular, color: C_MUTED })
    ry -= 12
  }

  const durationText = inv.durationDays ? `${inv.durationDays} Day(s)` : '1 Booking'
  page.drawText(durationText, {
    x: MARGIN + 315,
    y: tableTopY - thHeight - 22,
    size: 9.3,
    font: fontRegular,
    color: C_TEXT,
  })
  drawRightText(
    page,
    formatInr(inv.subtotalNumeric, hasRupeeGlyph),
    RIGHT_X - 12,
    tableTopY - thHeight - 22,
    fontBold,
    9.5,
    C_TEXT,
  )

  // Row 2: GST (18%)
  const row2H = 44
  const row2Y = row1Y - row2H
  page.drawRectangle({
    x: MARGIN,
    y: row2Y,
    width: CONTENT_W,
    height: row2H,
    color: C_WHITE,
  })
  page.drawLine({
    start: { x: MARGIN, y: row2Y },
    end: { x: RIGHT_X, y: row2Y },
    thickness: 0.75,
    color: C_BORDER,
  })

  page.drawText('Goods & Services Tax (GST @ 18%)', {
    x: MARGIN + 12,
    y: row1Y - 17,
    size: 9.5,
    font: fontBold,
    color: C_TEXT,
  })
  page.drawText('Statutory Indian GST on Digital Advertising Services (SAC 998361)', {
    x: MARGIN + 12,
    y: row1Y - 30,
    size: 8.3,
    font: fontRegular,
    color: C_MUTED,
  })
  page.drawText('18%', {
    x: MARGIN + 315,
    y: row1Y - 21,
    size: 9.3,
    font: fontRegular,
    color: C_TEXT,
  })
  drawRightText(
    page,
    formatInr(inv.gstNumeric, hasRupeeGlyph),
    RIGHT_X - 12,
    row1Y - 21,
    fontBold,
    9.5,
    C_TEXT,
  )

  // ── 5. RIGHT-ALIGNED SUMMARY BLOCK (ForceStore Style) + AMOUNT IN WORDS ───
  const totalsTopY = row2Y - 14
  const valColX = MARGIN + 365
  const valColW = CONTENT_W - 365
  const labelRightX = valColX - 14
  const tRowH = 24

  // Subtotal row
  page.drawRectangle({
    x: valColX,
    y: totalsTopY - tRowH,
    width: valColW,
    height: tRowH,
    color: C_ROW_ALT,
  })
  drawRightText(page, 'Taxable Subtotal', labelRightX, totalsTopY - 15, fontRegular, 9.2, C_BODY)
  drawRightText(
    page,
    formatInr(inv.subtotalNumeric, hasRupeeGlyph),
    RIGHT_X - 12,
    totalsTopY - 15,
    fontRegular,
    9.5,
    C_TEXT,
  )

  // GST row
  const gstRowY = totalsTopY - tRowH * 2
  page.drawRectangle({
    x: valColX,
    y: gstRowY,
    width: valColW,
    height: tRowH,
    color: C_WHITE,
  })
  drawRightText(page, 'GST (18%)', labelRightX, gstRowY + 9, fontRegular, 9.2, C_BODY)
  drawRightText(
    page,
    formatInr(inv.gstNumeric, hasRupeeGlyph),
    RIGHT_X - 12,
    gstRowY + 9,
    fontRegular,
    9.5,
    C_TEXT,
  )

  // Grand Total row
  const grandRowY = totalsTopY - tRowH * 3 - 4
  const grandH = 28
  page.drawRectangle({
    x: valColX,
    y: grandRowY,
    width: valColW,
    height: grandH,
    color: C_GRAND_BG,
  })
  page.drawRectangle({
    x: valColX,
    y: grandRowY,
    width: 3,
    height: grandH,
    color: C_PRIMARY,
  })
  drawRightText(page, 'Grand Total', labelRightX, grandRowY + 10, fontBold, 10.5, C_DARK)
  drawRightText(
    page,
    formatInr(inv.totalNumeric, hasRupeeGlyph),
    RIGHT_X - 12,
    grandRowY + 10,
    fontBold,
    11,
    C_PRIMARY,
  )

  // Left card: Payment Confirmed & Amount in Words
  const wordsBoxW = valColX - MARGIN - 24
  const wordsText = numberToIndianWords(inv.totalNumeric)
  const wordsLines = wrapText(wordsText, fontRegular, 8.5, wordsBoxW - 20)
  const wordsBoxH = Math.max(66, 46 + wordsLines.length * 11)
  const wordsBoxY = totalsTopY - wordsBoxH

  page.drawRectangle({
    x: MARGIN,
    y: wordsBoxY,
    width: wordsBoxW,
    height: wordsBoxH,
    color: C_ROW_ALT,
    borderColor: C_BORDER,
    borderWidth: 0.75,
  })
  page.drawText('PAYMENT VERIFIED · RAZORPAY', {
    x: MARGIN + 12,
    y: totalsTopY - 16,
    size: 7.5,
    font: fontBold,
    color: C_TEAL,
  })
  page.drawText('Amount in Words:', {
    x: MARGIN + 12,
    y: totalsTopY - 32,
    size: 8.5,
    font: fontBold,
    color: C_DARK,
  })
  let wy = totalsTopY - 45
  for (const line of wordsLines.slice(0, 3)) {
    page.drawText(line, { x: MARGIN + 12, y: wy, size: 8.5, font: fontRegular, color: C_BODY })
    wy -= 11
  }

  // ── 6. CENTERED THANK YOU FOOTER ──────────────────────────────────────────
  page.drawLine({
    start: { x: MARGIN, y: 88 },
    end: { x: RIGHT_X, y: 88 },
    thickness: 0.75,
    color: C_BORDER,
  })

  const tyText = 'THANK YOU FOR YOUR ORDER!'
  const tyW = fontBold.widthOfTextAtSize(tyText, 12.5)
  page.drawText(tyText, {
    x: (PAGE_W - tyW) / 2,
    y: 66,
    size: 12.5,
    font: fontBold,
    color: C_DARK,
  })

  const subText = 'If you have questions about your invoice, email us at founder@pixelword.in · https://pixelword.in'
  const subW = fontRegular.widthOfTextAtSize(subText, 8.5)
  page.drawText(subText, {
    x: (PAGE_W - subW) / 2,
    y: 50,
    size: 8.5,
    font: fontRegular,
    color: C_MUTED,
  })

  const noteText = 'This is a computer-generated GST Tax Invoice; no physical signature is required.'
  const noteW = fontRegular.widthOfTextAtSize(noteText, 7.5)
  page.drawText(noteText, {
    x: (PAGE_W - noteW) / 2,
    y: 36,
    size: 7.5,
    font: fontRegular,
    color: C_MUTED,
  })

  return pdfDoc.save()
}
