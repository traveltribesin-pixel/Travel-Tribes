import { PageFrame } from '@/components/site-shell'
import { getPublicTripsForPageAsync } from '@/lib/trips-store'
import { getPublicGalleryAsync, getPublicReviewsAsync } from '@/lib/cms-store'
import { Newsletter } from '@/components/trip-components'
import { HeroSection } from '@/components/hero-section'
import { BrandValuesSection } from '@/components/brand-values-section'
import { FeaturedRecognitionSection } from '@/components/featured-recognition-section'
import { UpcomingTripsSection } from '@/components/upcoming-trips-section'
import { ExploreCategoriesSection } from '@/components/explore-categories-section'
import { XmasNewYearSection } from '@/components/xmas-new-year-section'
import { DomesticJourneysSection } from '@/components/domestic-journeys-section'
import { CommunityBannerSection } from '@/components/community-banner-section'
import { InternationalTripsSection } from '@/components/international-trips-section'
import { HoneymoonEscapesSection } from '@/components/honeymoon-escapes-section'
import { VideoGallerySection } from '@/components/video-gallery-section'
import { ReviewsSection } from '@/components/reviews-section'
import { CustomTripBuilderSection } from '@/components/custom-trip-builder-section'
import { FaqAccordionSection } from '@/components/faq-accordion-section'
import { GallerySection } from '@/components/gallery-section'
import { BlogSection } from '@/components/blog-section'
import { HomeCtaSection } from '@/components/home-cta-section'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const [homeUpcoming, homeIntl, homeDomestic, publicGallery, publicReviews] = await Promise.all([
    getPublicTripsForPageAsync('home-upcoming'),
    getPublicTripsForPageAsync('home-international'),
    getPublicTripsForPageAsync('domestic'),
    getPublicGalleryAsync(),
    getPublicReviewsAsync(),
  ])

  return (
    <PageFrame>
      <main>
        {/* 1. Hero Section */}
        <HeroSection />

        {/* 2. Upcoming Trips (All Itineraries) */}
        <UpcomingTripsSection trips={homeUpcoming} />

        {/* Explore Categories Rail */}
        <ExploreCategoriesSection />

        {/* 3. Xmas & New Year Specials */}
        <XmasNewYearSection />

        {/* 4. High Impact Community Banner & WhatsApp CTA */}
        <CommunityBannerSection />

        {/* 5. International Trips */}
        <InternationalTripsSection trips={homeIntl} />

        {/* 6. Domestic Journeys */}
        <DomesticJourneysSection trips={homeDomestic} />



        <BrandValuesSection />

        {/* 7. Honeymoon Escapes */}
        {/* <HoneymoonEscapesSection /> */}

        {/* 11. Photo Gallery */}
        <GallerySection row1={publicGallery.row1} row2={publicGallery.row2} />

        {/* 8. Interactive Video Gallery & Tribe Reels */}
        <VideoGallerySection />

        {/* 9. Travellers Reviews */}
        <ReviewsSection reviews={publicReviews} />

        {/* 10. Can't find your trip? Make your own (Custom Trip Builder) */}
        <CustomTripBuilderSection />





        {/* 12. Featured & Recognition (Auto-sliding brand logos & media) */}
        <FeaturedRecognitionSection />
        {/* 11. Frequently Asked Questions Accordion Section */}
        <FaqAccordionSection
          title="Frequently Asked Questions"
          eyebrow="GOT QUESTIONS?"
          subtitle="Everything you need to know about our community trips, solo travel safety, on-ground trip captains, and bookings."
          showViewAllButton
        />

        {/* 13. Blog & Travel Guides */}
        <BlogSection />

        {/* 14. Community CTA Section  */}
        {/* <HomeCtaSection /> */}

        {/* 15. Newsletter */}
        <Newsletter />
      </main>
    </PageFrame>
  )
}
