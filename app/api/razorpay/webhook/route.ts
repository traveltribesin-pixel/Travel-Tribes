import { NextRequest, NextResponse } from 'next/server'
import { verifyRazorpayWebhookSignature, getRazorpayInstance } from '@/lib/razorpay'
import { calculateBookingPricing, sanitizeGuests } from '@/lib/pricing-calculator'
import { getStoredTripBySlugAsync } from '@/lib/trips-store'
import {
  isPaymentAlreadyProcessed,
  processConfirmedRazorpayPayment,
} from '@/lib/booking-confirmation'

function sanitizeString(input: unknown, maxLength: number = 250): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/[<>'"`;()]/g, '')
    .replace(/[\r\n]/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function sanitizeDateString(input: unknown, maxLength: number = 120): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/[<>'"`;]/g, '')
    .replace(/[\r\n]/g, ' ')
    .trim()
    .slice(0, maxLength)
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get('x-razorpay-signature') || ''

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      console.error('🚨 [Razorpay Webhook] Invalid webhook signature')
      return NextResponse.json(
        { success: false, error: 'Invalid webhook signature' },
        { status: 400 }
      )
    }

    const event = JSON.parse(rawBody)
    const eventType = String(event?.event || '')

    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      return NextResponse.json({ received: true, ignored: eventType })
    }

    const paymentEntity = event?.payload?.payment?.entity
    if (!paymentEntity || paymentEntity.status !== 'captured') {
      return NextResponse.json({ received: true, ignored: 'payment-not-captured' })
    }

    const razorpayPaymentId = sanitizeString(paymentEntity.id, 100)
    const razorpayOrderId = sanitizeString(paymentEntity.order_id, 100)

    if (!razorpayPaymentId || !razorpayOrderId) {
      return NextResponse.json({ received: true, ignored: 'missing-ids' })
    }

    if (isPaymentAlreadyProcessed(razorpayPaymentId)) {
      console.log(`ℹ️ [Razorpay Webhook] Payment ${razorpayPaymentId} already processed. Skipping duplicate.`)
      return NextResponse.json({ received: true, duplicate: true })
    }

    const notes = paymentEntity.notes || {}
    const tripSlug = sanitizeString(notes.tripSlug || '', 100)
    const selectedDate = sanitizeDateString(notes.travelDate || '', 120)
    const packageIndex = Number(notes.packageIndex ?? 0)
    const guests = sanitizeGuests(notes.guests ?? 1)
    const isDoubleSharing = notes.isDoubleSharing === 'true' || notes.isDoubleSharing === true
    const paymentType = notes.paymentType === 'full' ? 'full' : 'advance'
    const couponCode = sanitizeString(notes.couponCode || '', 30)

    if (!tripSlug) {
      console.warn(`⚠️ [Razorpay Webhook] Missing tripSlug in notes for payment ${razorpayPaymentId}`)
      return NextResponse.json({ received: true, ignored: 'missing-trip-metadata' })
    }

    const authoritativePricing = calculateBookingPricing({
      tripSlug,
      selectedDate,
      packageIndex,
      guests,
      isDoubleSharing,
      paymentType,
      couponCode,
      tripOverride: (await getStoredTripBySlugAsync(tripSlug)) || undefined,
    })

    const expectedAmountInPaise = Math.round(authoritativePricing.amountToPayToday * 100)
    if (paymentEntity.amount < expectedAmountInPaise) {
      console.error(
        `🚨 [Razorpay Webhook] Underpayment for ${razorpayPaymentId}: captured ${paymentEntity.amount} vs expected ${expectedAmountInPaise}`
      )
      return NextResponse.json({ received: true, warning: 'amount-mismatch' })
    }

    if (paymentEntity.amount > expectedAmountInPaise) {
      const razorpay = getRazorpayInstance()
      const orderDetails: any = razorpay
        ? await razorpay.orders.fetch(razorpayOrderId).catch(() => null)
        : null
      if (!orderDetails || orderDetails.amount !== expectedAmountInPaise) {
        console.error(
          `🚨 [Razorpay Webhook] Order amount mismatch for ${razorpayPaymentId}: order ${orderDetails?.amount} vs expected ${expectedAmountInPaise}`
        )
        return NextResponse.json({ received: true, warning: 'amount-mismatch' })
      }
    }

    const bookingId =
      sanitizeString(notes.bookingId || '', 50) ||
      `TT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
    const fullName = sanitizeString(notes.travellerName || 'Valued Traveller', 100)
    const email = sanitizeString(notes.travellerEmail || paymentEntity.email || '', 120).toLowerCase()
    const phone = sanitizeString(notes.travellerPhone || paymentEntity.contact || '', 30)
    const travelDate = selectedDate || 'Confirmed Departure Batch'
    const paymentMethodUsed = paymentEntity.method ? String(paymentEntity.method).toUpperCase() : 'ONLINE'

    const result = await processConfirmedRazorpayPayment({
      bookingId,
      razorpayOrderId,
      razorpayPaymentId,
      paymentMethodUsed,
      authoritativePricing,
      tripSlug,
      travelDate,
      fullName,
      email,
      phone,
      age: '',
      city: '',
      specialRequest: '',
      travellersRoster: [{ fullName, age: '', gender: 'Male', phone, email }],
      sourceTag: 'webhook',
    })

    console.log(
      `✅ [Razorpay Webhook] Processed ${razorpayPaymentId} (${bookingId}) | alreadyProcessed=${result.alreadyProcessed}`
    )
    return NextResponse.json({ received: true, bookingId, alreadyProcessed: result.alreadyProcessed })
  } catch (err: any) {
    console.error('❌ [Razorpay Webhook] Error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'Webhook processing error' },
      { status: 500 }
    )
  }
}
