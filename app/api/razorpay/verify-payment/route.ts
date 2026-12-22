import { NextRequest, NextResponse } from 'next/server'
import { verifyRazorpaySignature, getRazorpayInstance } from '@/lib/razorpay'
import { calculateBookingPricing, sanitizeGuests } from '@/lib/pricing-calculator'
import { getStoredTripBySlugAsync } from '@/lib/trips-store'
import {
  isPaymentAlreadyProcessed,
  processConfirmedRazorpayPayment,
} from '@/lib/booking-confirmation'

// Rate limiter
const verifyRequestCounts = new Map<string, { count: number; timestamp: number }>()

function isRateLimited(ip: string, maxRequests: number = 30, windowMs: number = 60000): boolean {
  const now = Date.now()
  const record = verifyRequestCounts.get(ip)

  if (!record || now - record.timestamp > windowMs) {
    verifyRequestCounts.set(ip, { count: 1, timestamp: now })
    return false
  }

  if (record.count >= maxRequests) {
    return true
  }

  record.count++
  return false
}

// Anti-XSS and Anti-Header Injection Sanitizer
function sanitizeString(input: unknown, maxLength: number = 250): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/[<>'"`;()]/g, '')
    .replace(/[\r\n]/g, ' ') // prevent email header injection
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
    const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '127.0.0.1'
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { success: false, error: 'Too many verification attempts. Please wait.' },
        { status: 429 }
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Invalid verification request payload.' },
        { status: 400 }
      )
    }

    const razorpay_order_id = sanitizeString(body.razorpay_order_id, 100)
    const razorpay_payment_id = sanitizeString(body.razorpay_payment_id, 100)
    const razorpay_signature = String(body.razorpay_signature || '').trim()
    const bookingId = sanitizeString(body.bookingId, 50)
    const traveller = body.traveller || {}
    const bookingConfig = body.bookingConfig || {}

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { success: false, error: 'Missing required Razorpay verification credentials.' },
        { status: 400 }
      )
    }

    // 1. REPLAY ATTACK / WEBHOOK DEDUP CHECK
    if (isPaymentAlreadyProcessed(razorpay_payment_id)) {
      console.warn(`⚠️ [Razorpay] Payment ${razorpay_payment_id} already verified and recorded.`)
      return NextResponse.json({
        success: true,
        bookingId,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        note: 'Payment has already been verified and recorded.',
      })
    }

    // 2. CRYPTOGRAPHIC SIGNATURE VERIFICATION (Timing-Safe)
    const isSignatureValid = verifyRazorpaySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    })

    if (!isSignatureValid) {
      console.error(`🚨 [Security Alert] Cryptographic signature MISMATCH for Payment: ${razorpay_payment_id}`)
      return NextResponse.json(
        {
          success: false,
          error: 'Payment verification failed: Signature mismatch or tampering detected.',
        },
        { status: 400 }
      )
    }

    // 3. DIRECT RAZORPAY API AUDIT & STATUS VERIFICATION
    const razorpay = getRazorpayInstance()
    if (!razorpay) {
      return NextResponse.json(
        { success: false, error: 'Razorpay server instance not initialized.' },
        { status: 500 }
      )
    }

    const paymentDetails: any = await razorpay.payments.fetch(razorpay_payment_id).catch((err) => {
      console.error('Failed to fetch payment details from Razorpay:', err)
      return null
    })

    if (!paymentDetails) {
      return NextResponse.json(
        { success: false, error: 'Could not fetch verified payment record from Razorpay.' },
        { status: 400 }
      )
    }

    // Verify order ID on Razorpay matches our order ID
    if (paymentDetails.order_id !== razorpay_order_id) {
      console.error(`🚨 [Security Alert] Order ID mismatch! Payment Order: ${paymentDetails.order_id} vs Request Order: ${razorpay_order_id}`)
      return NextResponse.json(
        { success: false, error: 'Order ID mismatch between Razorpay record and request.' },
        { status: 400 }
      )
    }

    // Verify payment status is captured or authorized
    if (paymentDetails.status !== 'captured' && paymentDetails.status !== 'authorized') {
      console.error(`🚨 [Security Alert] Payment not captured. Status: ${paymentDetails.status}`)
      return NextResponse.json(
        { success: false, error: `Payment is in '${paymentDetails.status}' status, not captured.` },
        { status: 400 }
      )
    }

    // 4. SERVER-SIDE PRICE RECONCILIATION
    // Recalculate price strictly from database/data to ensure zero amount tampering
    const tripSlug = sanitizeString(bookingConfig.tripSlug || paymentDetails.notes?.tripSlug || '', 100)
    const selectedDate = sanitizeDateString(
      bookingConfig.date || bookingConfig.selectedDate || traveller.date || paymentDetails.notes?.travelDate || '',
      120
    )
    const packageIndex = Number(bookingConfig.packageIndex ?? paymentDetails.notes?.packageIndex ?? 0)
    const guests = sanitizeGuests(bookingConfig.guests ?? paymentDetails.notes?.guests ?? 1)
    const isDoubleSharing = Boolean(bookingConfig.isDoubleSharing ?? paymentDetails.notes?.isDoubleSharing === 'true')
    const paymentType = (bookingConfig.paymentType ?? paymentDetails.notes?.paymentType) === 'full' ? 'full' : 'advance'
    const couponCode = sanitizeString(bookingConfig.couponCode || paymentDetails.notes?.couponCode || '', 30)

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

    // Compare captured amount in paise with server-computed expected amount.
    // Allow Razorpay customer convenience fees / credit card surcharges (where captured > expected)
    // as long as captured >= expected and the Razorpay order itself was created for expectedAmountInPaise.
    if (paymentDetails.amount < expectedAmountInPaise) {
      console.error(
        `🚨 [CRITICAL TAMPER ALERT] Underpayment! Captured: ${paymentDetails.amount} paise (₹${paymentDetails.amount / 100}) vs Expected: ${expectedAmountInPaise} paise (₹${authoritativePricing.amountToPayToday})`
      )
      return NextResponse.json(
        {
          success: false,
          error: `Payment amount ₹${paymentDetails.amount / 100} is less than verified trip price ₹${authoritativePricing.amountToPayToday}. Booking flagged.`,
        },
        { status: 400 }
      )
    }

    if (paymentDetails.amount > expectedAmountInPaise) {
      const orderDetails: any = await razorpay.orders.fetch(razorpay_order_id).catch(() => null)
      if (!orderDetails || orderDetails.amount !== expectedAmountInPaise) {
        console.error(
          `🚨 [CRITICAL TAMPER ALERT] Order Amount Mismatch! Order: ${orderDetails?.amount} vs Expected: ${expectedAmountInPaise}`
        )
        return NextResponse.json(
          {
            success: false,
            error: `Payment amount ₹${paymentDetails.amount / 100} does not match verified trip price ₹${authoritativePricing.amountToPayToday}. Booking flagged.`,
          },
          { status: 400 }
        )
      }
      console.log(
        `ℹ️ [Razorpay] Convenience fee detected on ${razorpay_payment_id}: Order ₹${expectedAmountInPaise / 100}, Captured ₹${paymentDetails.amount / 100}`
      )
    }

    // 5. Sanitize Traveller Information for notifications
    const fullName = sanitizeString(traveller.fullName || paymentDetails.notes?.travellerName || 'Valued Traveller', 100)
    const email = sanitizeString(traveller.email || paymentDetails.notes?.travellerEmail || paymentDetails.email || '', 120).toLowerCase()
    const phone = sanitizeString(traveller.phone || paymentDetails.notes?.travellerPhone || paymentDetails.contact || '', 30)
    const age = Number(traveller.age) || ''
    const city = sanitizeString(traveller.city, 80)
    const specialRequest = sanitizeString(traveller.specialRequest, 500)
    const travelDate = sanitizeDateString(traveller.date || selectedDate || paymentDetails.notes?.travelDate || 'Confirmed Departure Batch', 120)

    const rawTravellers = Array.isArray(traveller.travellers) ? traveller.travellers : []
    const travellersRoster = rawTravellers.length > 0
      ? rawTravellers
      : [{ fullName, age: Number(age) || '', gender: 'Male', phone, email }]

    const paymentMethodUsed = paymentDetails.method ? String(paymentDetails.method).toUpperCase() : 'ONLINE'

    // 6. Idempotent Confirmation, Emails, Google Sheets & CRM Sync
    await processConfirmedRazorpayPayment({
      bookingId,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      paymentMethodUsed,
      authoritativePricing,
      tripSlug,
      travelDate,
      fullName,
      email,
      phone,
      age,
      city,
      specialRequest,
      travellersRoster,
      sourceTag: 'verify-payment',
    })

    return NextResponse.json({
      success: true,
      bookingId,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
    })
  } catch (error: any) {
    console.error('❌ [Razorpay] Verification Error:', error)
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Server error verifying Razorpay payment.',
      },
      { status: 500 }
    )
  }
}
