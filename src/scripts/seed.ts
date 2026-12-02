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
  }

  console.log('✅ Database seeding finished cleanly!')
}
