import { revalidatePath } from 'next/cache'

/**
 * Revalidates all public trip listing pages, booking checkout, and the specific itinerary detail page
 * whenever an itinerary is created, edited, deleted, or toggled in the Admin CMS.
 */
export function revalidateTripPages(slug?: string) {
  const paths = [
    '/',
    '/upcoming-trips',
    '/domestic-trips',
    '/international-trips',
    '/weekend-getaways',
    '/xmas-new-year-trips',
    '/xmas-new-year',
    '/corporate-trips',
    '/corporate',
    '/book',
  ]

  for (const p of paths) {
    try {
      revalidatePath(p)
    } catch {
      // Ignore revalidation errors outside Next.js request context
    }
  }

  if (slug) {
    try {
      revalidatePath(`/itinerary/${slug}`)
    } catch {
      // Ignore
    }
  }
}
