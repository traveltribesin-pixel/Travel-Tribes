import type { Metadata } from 'next'
import { TripsPage } from '@/app/trips-page'
import { xmasNewYearTrips } from '@/lib/travel-data'
import { getPublicTripsForPageAsync } from '@/lib/trips-store'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Xmas & New Year Trips 2026-2027 | Festive Group Escapes | Travel Tribes',
  description: 'Celebrate Christmas & New Year with Travel Tribes. Exclusive festive batches to Gokarna, Coorg, Hampi, Udaipur and Spiti with fireworks, beach countdowns and parties.',
  openGraph: {
    title: 'Xmas & New Year Trips 2026-2027 | Festive Group Escapes | Travel Tribes',
    description: 'Celebrate Christmas & New Year with Travel Tribes. Exclusive festive batches to Gokarna, Coorg, Hampi, Udaipur and Spiti with fireworks, beach countdowns and parties.',
    images: ['/image/travel-tribes-og-group.jpg']
  }
}

const categories = [
  { value: 'All', title: 'All' },
  { value: 'Domestic', title: 'Domestic' },
  { value: 'International', title: 'International' },
]

export default async function Page() {
  const storeTrips = await getPublicTripsForPageAsync('festive')
  const sourceTrips = storeTrips.length > 0 ? storeTrips : xmasNewYearTrips
  const sortedXmasTrips = [
    ...sourceTrips.filter((t) => t.slug === 'spiti-valley-xmas-new-year-mumbai'),
    ...sourceTrips.filter((t) => t.slug !== 'spiti-valley-xmas-new-year-mumbai'),
  ]

  return (
    <TripsPage
      eyebrow="Holiday Celebrations 🎉"
      title="Xmas & New Year Trips."
      intro="Ring in 2027 with unforgettable beach countdowns, snowy mountain bonfires, starry desert camps, and your favorite travel tribe."
      image="https://images.unsplash.com/photo-1517824806704-9040b037703b?auto=format&fit=crop&w=2200&q=88"
      trips={sortedXmasTrips}
      categories={categories}
    />
  )
}

