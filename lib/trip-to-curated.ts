import type { Trip } from '@/lib/travel-data'
import type { CuratedItinerary, AvailableBatchOption } from '@/lib/curated-itinerary-constants'
import {
  DEFAULT_BANK_ACCOUNT,
  DEFAULT_POINTS_TO_BE_NOTED,
  DEFAULT_WHY_TRAVEL_TRIBES
} from '@/lib/curated-itinerary-constants'
import { generateProfessionalDayTitle } from '@/lib/day-title-generator'
import { getLuxuryImagesForDestination } from '@/lib/itinerary-images'
import { filterUpcomingDates } from '@/lib/date-utils'
import { resolveTripDynamicPackages } from '@/lib/pricing-calculator'

export interface ConvertTripOptions {
  clientName?: string
  clientPhone?: string
  clientEmail?: string
}

/**
 * Converts any standard Trip into a CuratedItinerary object
 * with ALL available batch dates, exact prices, and destination-accurate images.
 */
export function convertTripToCuratedItinerary(trip: Trip, options?: ConvertTripOptions): CuratedItinerary {
  const totalDays = trip.itinerary?.length || 1
  const destMedia = getLuxuryImagesForDestination(trip.location || trip.title)

  // Strictly use this trip's images or destination-specific media (NEVER random fallbacks)
  let galleryImages = (trip.gallery || []).map((g) => g.image).filter(Boolean)
  if (galleryImages.length === 0 && destMedia.gallery && destMedia.gallery.length > 0) {
    galleryImages = destMedia.gallery
  }

  const mappedDays = (trip.itinerary || []).map((d) => {
    const dayTitle = d.title && d.title.trim().length > 0
      ? d.title.trim()
      : generateProfessionalDayTitle({
          dayNumber: d.day,
          totalDays,
          customTitle: d.title,
          destination: trip.location
        })

    const dayImg =
      trip.gallery?.[d.day - 1]?.image ||
      (galleryImages.length > 0 ? galleryImages[(d.day - 1) % galleryImages.length] : trip.image)

    const activities = d.activities || []
    const mealsLine = activities.find((a) => /^\s*meals?\s*:/i.test(a))
    const extractedMeals = mealsLine
      ? mealsLine.replace(/^\s*meals?\s*:/i, '').replace(/\.$/, '').trim()
      : ''

    return {
      day: d.day,
      title: dayTitle,
      guidedTour: false,
      points: activities,
      meals: extractedMeals ? [extractedMeals] : [],
      stay: '',
      image: dayImg
    }
  })

  const locationGlimpses = (trip.gallery && trip.gallery.length > 0)
    ? trip.gallery.slice(0, 4).map((g, i) => ({
        name: g.alt || `${trip.location} Highlight ${i + 1}`,
        image: g.image
      }))
    : galleryImages.slice(0, 4).map((img, i) => ({
        name: `${trip.location} Highlight ${i + 1}`,
        image: img
      }))

  const rawPrice = trip.price ? trip.price.replace(/[^\d]/g, '') : '20999'
  const basePriceFormatted = trip.price || '₹20,999'

  // Build upcoming batch dates with exact dynamic pricing & sold-out status
  const availableBatches: AvailableBatchOption[] = []
  const upcomingDates = trip.dates && trip.dates.length > 0 ? filterUpcomingDates(trip.dates) : []

  if (upcomingDates.length > 0) {
    upcomingDates.forEach((dateStr) => {
      const isDateSoldOut = dateStr.toLowerCase().includes('sold out')
      const resolved = resolveTripDynamicPackages(trip, dateStr)
      const allPkgsSoldOut = resolved.packages.length > 0 && resolved.packages.every((p) => p.soldOut)
      const firstOpenPkg = resolved.packages.find((p) => !p.soldOut)

      let bPrice = firstOpenPkg?.price || resolved.packages[0]?.price || basePriceFormatted
      if (isDateSoldOut || allPkgsSoldOut) {
        bPrice = 'Sold Out'
      }

      let bNote = resolved.isFestive ? 'Festive Special Batch' : resolved.isLongWeekend ? 'Long Weekend Batch' : ''
      const match = dateStr.match(/\((.*?)\)/)
      if (match) {
        bNote = match[1]
      }

      const cleanDate = dateStr.replace(/\(.*?\)/, '').trim()

      availableBatches.push({
        date: cleanDate,
        price: bPrice,
        note: bNote || 'Regular Batch',
        status: isDateSoldOut || allPkgsSoldOut ? 'Sold Out' : 'Open'
      })
    })
  } else if (trip.date) {
    availableBatches.push({
      date: trip.date,
      price: basePriceFormatted,
      note: 'Upcoming Batch'
    })
  }

  // Exact Pricing Options from the first open upcoming date (or trip packages)
  const firstOpenDate = upcomingDates.find((d) => !d.toLowerCase().includes('sold out')) || upcomingDates[0] || trip.date
  const resolvedDefault = resolveTripDynamicPackages(trip, firstOpenDate)
  const pricingOptionsList = resolvedDefault.packages
    .filter((p) => !p.soldOut)
    .map((p) => ({
      label: p.label,
      price: p.price,
      note: p.note
    }))

  const primaryBatchDates = availableBatches.map((b) => b.date)

  // Standard circuit route cleanly formatted without any "Day 1:" or "Day 2:" prefixes
  const cleanCircuitRoute = (trip.location || '')
    .replace(/Day\s*\d+\s*[:\-➔→]?\s*/gi, '')
    .replace(/[•·—–\u2014\u2013\u2022\u00B7]/g, ' • ')
    .replace(/\s*->\s*/g, ' • ')
    .replace(/\s*➔\s*/g, ' • ')
    .replace(/\s*→\s*/g, ' • ')
    .replace(/\s*[•·]+\s*/g, ' • ')
    .replace(/\s+/g, ' ')
    .replace(/^[•·\s]+|[•·\s]+$/g, '')
    .trim() || trip.location

  const incList = trip.inclusions || []
  const mealInclusion = incList.find((inc) =>
    /meal|breakfast|dinner|lunch/i.test(inc)
  )
  const transportInclusion = incList.find((inc) =>
    /train|sleeper|3ac|2ac|non-ac|tempo|traveller|bus|cab|vehicle|ferry|flight|transfer|transport|jeep|suv/i.test(inc)
  )
  const stayInclusion = incList.find((inc) =>
    /stay|hotel|camp|resort|homestay|hostel|accommodation|room|sharing/i.test(inc)
  )

  return {
    id: trip.id,
    slug: trip.slug,
    tripType: 'group',
    title: trip.title,
    subtitle: `${trip.region?.toUpperCase() || 'COMMUNITY'} EXPEDITION • TRAVEL TRIBES`,
    destination: trip.location,
    duration: trip.duration,
    routeText: cleanCircuitRoute,
    bannerImage: trip.image || destMedia.hero,
    overview: trip.description,
    highlights: trip.highlights || [],
    highlightImages: galleryImages.slice(0, 4),
    locationGlimpses: locationGlimpses,
    clientName: options?.clientName || 'Valued Tribe Explorer',
    clientPhone: options?.clientPhone,
    clientEmail: options?.clientEmail,
    travelDates: trip.dates && trip.dates.length > 1 ? undefined : (trip.date || trip.dates?.[0]),
    batchDates: primaryBatchDates,
    availableBatches: availableBatches,
    mealPlan: mealInclusion || 'As per Day-wise Itinerary & Inclusions',
    hotels: [],
    cityWiseStay: stayInclusion
      ? [{ city: trip.location, nights: stayInclusion }]
      : [{ city: trip.location, nights: trip.duration }],
    transport: {
      vehicleType: transportInclusion || 'As per Package Inclusions & Itinerary',
      pickupDrop: 'As per Selected Package',
      includedFeatures: []
    },
    days: mappedDays,
    inclusions: trip.inclusions || [],
    exclusions: trip.exclusions || [],
    quotation: {
      tripleSharingPrice: rawPrice,
      pricePerPerson: rawPrice,
      advanceAmount: trip.bookingAmount ? trip.bookingAmount.replace(/[^\d]/g, '') : '4000',
      balancePendingAmount: 'Payable before departure',
      pricingOptions: pricingOptionsList
    },
    accountDetails: DEFAULT_BANK_ACCOUNT,
    pointsToBeNoted: trip.policies || [],
    whyTravelTribes: DEFAULT_WHY_TRAVEL_TRIBES,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
}
