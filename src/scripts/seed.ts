import { getPayload } from 'payload'
import config from '../payload.config'
import { CITY_SEO_DATA } from '../lib/seo'

export async function seedDatabase() {
  const payload = await getPayload({ config })
  console.log('🌱 Starting PixelWord database seeding...')

  for (const city of CITY_SEO_DATA) {
    const existing = await payload.find({
      collection: 'cities' as any,
      where: { slug: { equals: city.slug } },
      limit: 1,
      overrideAccess: true,
    })

    if (existing.docs.length === 0) {
      await payload.create({
        collection: 'cities' as any,
        overrideAccess: true,
        data: {
          name: city.name,
          slug: city.slug,
          state: city.state,
          country: 'India',
          icon: city.icon,
          totalSpaces: 30,
          occupiedSpaces: 0,
          occupancyRate: 0,
          basePriceDaily: 50,
          active: true,
        },
      })
      console.log(`  ✓ Seeded city: ${city.name}`)
    }

    const cityDoc =
      existing.docs[0] ||
      (
        await payload.find({
          collection: 'cities' as any,
          where: { slug: { equals: city.slug } },
          limit: 1,
          overrideAccess: true,
        })
      ).docs[0]

    if (cityDoc) {
      const existingSlots = await payload.find({
        collection: 'inventory-slots' as any,
        where: { city: { equals: cityDoc.id } },
        limit: 1,
        overrideAccess: true,
      })
      if (existingSlots.totalDocs === 0) {
        const prefix = city.slug === 'bangalore' ? 'BLR' : city.slug.slice(0, 3).toUpperCase()
        const configs: Array<{ w: number; h: number; size: 'small' | 'medium' | 'large'; price: number }> = [
          { w: 200, h: 200, size: 'medium', price: 150 },
          { w: 400, h: 200, size: 'large', price: 300 },
          { w: 100, h: 100, size: 'small', price: 50 },
          { w: 200, h: 200, size: 'medium', price: 150 },
        ]
        let idx = 1
        for (let r = 0; r < 6; r++) {
          let currentX = 80
          const rowY = r * 260 + 80
          for (let c = 0; c < 5; c++) {
            const cfg = configs[(r + c) % configs.length]
            await payload.create({
              collection: 'inventory-slots' as any,
              overrideAccess: true,
              data: {
                slotIdentifier: `${prefix}-${String(idx).padStart(4, '0')}`,
                city: cityDoc.id,
                x: currentX,
                y: rowY,
                width: cfg.w,
                height: cfg.h,
                sizeCategory: cfg.size,
                status: 'available',
                basePriceDaily: cfg.price,
                category: 'General',
              },
            })
            currentX += cfg.w + 40
            idx++
          }
        }
        console.log(`  ✓ Seeded 30 grid slots for ${city.name}`)
      }
    }
  }

  console.log('✅ Database seeding finished cleanly!')
}
