export const SITE_URL = 'https://pixelword.in'

export function getCanonicalSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.FIGMA_PUBLIC_URL
  if (configured && /^https?:\/\/(?!localhost|127\.0\.0\.1)/i.test(configured)) {
    return configured.replace(/\/+$/, '')
  }
  return SITE_URL
}

export interface CitySeoEntry {
  slug: string
  name: string
  state: string
  icon: string
  headline: string
  description: string
  highlights: string[]
  keywords: string[]
}

export const CITY_SEO_DATA: CitySeoEntry[] = [
  {
    slug: 'mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    icon: '🌊',
    headline: 'Interactive Digital Ad Canvas in Mumbai',
    description:
      'Book interactive pixel advertising space in Mumbai on PixelWord. Launch hyper-local digital campaigns across South Mumbai, Bandra, Andheri, BKC, and Lower Parel starting at ₹50/day with instant UPI booking.',
    highlights: ['Bandra-Kurla Complex (BKC)', 'Andheri & Western Suburbs', 'Lower Parel & South Mumbai', 'Navi Mumbai & Thane'],
    keywords: [
      'digital advertising mumbai',
      'pixel canvas mumbai',
      'billboard ads mumbai',
      'hyperlocal ads mumbai',
      'online advertising mumbai',
    ],
  },
  {
    slug: 'delhi',
    name: 'Delhi NCR',
    state: 'Delhi NCR',
    icon: '🕌',
    headline: 'Interactive Digital Ad Canvas in Delhi NCR',
    description:
      'Promote your business on the Delhi NCR digital advertising canvas on PixelWord. Reach audiences across Connaught Place, Gurugram, Noida, and South Delhi with interactive CTA buttons from ₹50/day.',
    highlights: ['Connaught Place & Central Delhi', 'Gurugram Cyber City', 'Noida Sector 18 & Expressway', 'South Delhi & Saket'],
    keywords: [
      'digital advertising delhi',
      'delhi ncr ads',
      'gurugram digital billboard',
      'noida hyperlocal advertising',
      'pixelword delhi',
    ],
  },
  {
    slug: 'bangalore',
    name: 'Bangalore',
    state: 'Karnataka',
    icon: '🌳',
    headline: 'Interactive Digital Ad Canvas in Bangalore',
    description:
      'Launch interactive pixel campaigns in Bangalore on PixelWord. Ideal for startups, SaaS brands, cafes, and local businesses targeting Indiranagar, Koramangala, HSR Layout, and Whitefield from ₹50/day.',
    highlights: ['Indiranagar & MG Road', 'Koramangala & HSR Layout', 'Whitefield Tech Corridor', 'Electronic City & Outer Ring Road'],
    keywords: [
      'digital advertising bangalore',
      'bengaluru startup ads',
      'koramangala local ads',
      'interactive billboard bangalore',
      'pixelword bangalore',
    ],
  },
  {
    slug: 'chennai',
    name: 'Chennai',
    state: 'Tamil Nadu',
    icon: '🏛️',
    headline: 'Interactive Digital Ad Canvas in Chennai',
    description:
      'Claim high-visibility digital ad space in Chennai on PixelWord. Reach customers across T. Nagar, Anna Nagar, OMR, Adyar, and Velachery with instant UPI checkout starting at ₹50/day.',
    highlights: ['T. Nagar & Nungambakkam', 'OMR IT Corridor', 'Anna Nagar & Kilpauk', 'Adyar, Velachery & Guindy'],
    keywords: [
      'digital advertising chennai',
      'chennai local ads',
      'omr digital billboard',
      'hyperlocal marketing chennai',
      'pixelword chennai',
    ],
  },
  {
    slug: 'hyderabad',
    name: 'Hyderabad',
    state: 'Telangana',
    icon: '💎',
    headline: 'Interactive Digital Ad Canvas in Hyderabad',
    description:
      'Book live interactive pixel ad space in Hyderabad on PixelWord. Connect with audiences in HITEC City, Gachibowli, Banjara Hills, and Jubilee Hills with transparent daily pricing from ₹50/day.',
    highlights: ['HITEC City & Madhapur', 'Gachibowli Financial District', 'Banjara Hills & Jubilee Hills', 'Secunderabad & Begumpet'],
    keywords: [
      'digital advertising hyderabad',
      'hitec city digital ads',
      'hyderabad local promotion',
      'pixelword hyderabad',
    ],
  },
  {
    slug: 'pune',
    name: 'Pune',
    state: 'Maharashtra',
    icon: '🏔️',
    headline: 'Interactive Digital Ad Canvas in Pune',
    description:
      'Advertise on PixelWord’s interactive Pune digital canvas. Target Koregaon Park, Hinjewadi, Baner, Viman Nagar, and Kothrud with clickable WhatsApp, call, and website CTAs from ₹50/day.',
    highlights: ['Koregaon Park & Kalyani Nagar', 'Hinjewadi IT Park', 'Baner & Balewadi', 'Viman Nagar & Shivajinagar'],
    keywords: [
      'digital advertising pune',
      'pune hyperlocal ads',
      'hinjewadi brand ads',
      'pixelword pune',
    ],
  },
  {
    slug: 'kolkata',
    name: 'Kolkata',
    state: 'West Bengal',
    icon: '🌉',
    headline: 'Interactive Digital Ad Canvas in Kolkata',
    description:
      'Reserve digital advertising blocks in Kolkata on PixelWord. Showcase your brand across Park Street, Salt Lake Sector V, New Town, and Ballygunge with instant live publishing from ₹50/day.',
    highlights: ['Park Street & Esplanade', 'Salt Lake Sector V', 'New Town Action Area', 'Ballygunge & Alipore'],
    keywords: [
      'digital advertising kolkata',
      'kolkata local ads',
      'salt lake digital marketing',
      'pixelword kolkata',
    ],
  },
  {
    slug: 'ahmedabad',
    name: 'Ahmedabad',
    state: 'Gujarat',
    icon: '🪁',
    headline: 'Interactive Digital Ad Canvas in Ahmedabad',
    description:
      'Book interactive pixel advertising slots in Ahmedabad on PixelWord. Promote your business across SG Highway, Prahlad Nagar, CG Road, and GIFT City corridor from ₹50/day.',
    highlights: ['SG Highway & Bodakdev', 'Prahlad Nagar & Satellite', 'CG Road & Navrangpura', 'GIFT City Corridor'],
    keywords: [
      'digital advertising ahmedabad',
      'ahmedabad business ads',
      'sg highway marketing',
      'pixelword ahmedabad',
    ],
  },
]

export function getCitySeoBySlug(slug: string): CitySeoEntry | undefined {
  const normalized = slug.toLowerCase().trim()
  return CITY_SEO_DATA.find((c) => c.slug === normalized)
}

export interface FaqItem {
  question: string
  answer: string
}

export const PIXELWORD_FAQS: FaqItem[] = [
  {
    question: 'What is PixelWord and how does the digital ad canvas work?',
    answer:
      'PixelWord is a location-based digital advertising marketplace across 8 major Indian metros. Visitors can browse city canvases, pick an available block (100×100, 200×200, or 400×200 px), preview their creative with a clickable CTA (Website, WhatsApp, Call, or Directions), and sign in only at the final UPI checkout step.',
  },
  {
    question: 'Who sees my ad on PixelWord?',
    answer:
      'Every city canvas is indexed on dedicated metro discovery pages (/cities/mumbai, /cities/bangalore, etc.), explored by local shoppers browsing categories like Restaurants, Real Estate, Tech, and Retail, and shared through advertiser links and regional promotions. Visitors can tap your block to call, message on WhatsApp, open Maps directions, or visit your website directly.',
  },
  {
    question: 'How much does it cost to advertise on PixelWord?',
    answer:
      'Pricing is transparent across every city canvas: Small (100×100 px) is ₹50/day (7-Day Starter Pack ₹350 + GST), Medium (200×200 px) is ₹150/day (7-Day Starter Pack ₹1,050 + GST), and Large (400×200 px) is ₹300/day (7-Day Starter Pack ₹2,100 + GST), plus 18% GST. Longer bookings save 5% (14+ days) up to 25% (90+ days).',
  },
  {
    question: 'Can businesses enter a GSTIN to claim 18% GST Input Tax Credit (ITC)?',
    answer:
      'Yes. At checkout, registered businesses can enter their 15-character GSTIN before paying. Your 18% GST tax invoice (with base subtotal, 18% GST breakdown, UTR reference, and business GSTIN when supplied) is emailed upon settlement and remains downloadable as a receipt from your Advertiser Dashboard.',
  },
  {
    question: 'Can I edit my banner or CTA link after going live, and are ads moderated?',
    answer:
      'All creatives pass automated image validation and moderation checks against restricted categories (illegal products, gambling, adult content, misleading financial claims, or copyright infringement). You can review and update your campaign details from your Dashboard or request a live creative/CTA swap via support@pixelword.in without losing active days.',
  },
  {
    question: 'What happens if my UPI payment succeeds but the ad does not activate?',
    answer:
      'Once you transfer via GPay, PhonePe, Paytm, or BHIM and submit your 12-digit UTR, your slot is held in verification. If activation does not complete automatically within 4 business hours, email your Order ID and UTR to support@pixelword.in—our team will immediately activate your full paid duration or process a 100% UPI refund within 5–7 business days.',
  },
  {
    question: 'Which Indian cities are available on PixelWord?',
    answer:
      'PixelWord currently offers live interactive canvases in Mumbai, Delhi NCR, Bangalore, Chennai, Hyderabad, Pune, Kolkata, and Ahmedabad.',
  },
]
