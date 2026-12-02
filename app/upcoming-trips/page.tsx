import type { Metadata } from 'next'
import { TripsPage } from '@/app/trips-page'
import { trips } from '@/lib/travel-data'
import { getPublicTripsForPageAsync } from '@/lib/trips-store'
import { isTripUpcoming } from '@/lib/date-utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Upcoming Group Trips in India and Abroad | Travel with Strangers | Travel Tribes',
  description: 'Join curated group trips across India and international with Travel Tribes. Meet like-minded travellers, explore amazing destinations and create unforgettable memories.',
  openGraph: {
    title: 'Upcoming Group Trips in India and Abroad | Travel with Strangers | Travel Tribes',
    description: 'Join curated group trips across India and international with Travel Tribes. Meet like-minded travellers, explore amazing destinations and create unforgettable memories.',
    images: ['/image/travel-tribes-og-group.jpg']
  }
}

const categories = [
  { value: 'All', title: 'All' },
  { value: 'Weekend', title: 'Weekend Getaways' },
  { value: 'Domestic', title: 'Domestic' },
  { value: 'International', title: 'International' },
  { value: 'Xmas & New Year', title: 'Xmas & New Year' },
]

export default async function Page() {
  const storeTrips = await getPublicTripsForPageAsync('upcoming')
  const baseSource = storeTrips.length > 0 ? storeTrips : trips
  const filtered = baseSource.filter(
    (t) =>
      !t.slug.startsWith('hampi') &&
      !t.slug.startsWith('jawai') &&
      t.slug !== 'spiti-valley-chandrataal' &&
      isTripUpcoming(t)
  )

  const upcomingTrips = [
    ...filtered.filter((t) => t.slug === 'spiti-valley-xmas-new-year-mumbai'),
    ...filtered.filter((t) => t.slug !== 'spiti-valley-xmas-new-year-mumbai'),
  ]

  return (
    <TripsPage
      eyebrow="The calendar"
      title="Upcoming trips."
      intro="The next places we are going, and the people you could go with. Pick a date, then let the anticipation begin."
      image="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=2200&q=88"
      trips={upcomingTrips}
      categories={categories}
    />
  )
}
