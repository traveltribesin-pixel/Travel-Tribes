import type { PricingBreakdown } from '@/lib/pricing-calculator'
import { sendEmail, getAdminEmails } from '@/lib/mail'
import { appendToGoogleSheet } from '@/lib/google-sheets'
import { sendLeadToThriviaCRM } from '@/lib/thrivia-crm'
import { addBooking, addLead, getBookings } from '@/lib/crm-store'

// Shared in-memory ledger across both verify-payment and webhook routes
const processedPayments = new Set<string>()

export function isPaymentAlreadyProcessed(paymentId: string): boolean {
  if (!paymentId) return false
  if (processedPayments.has(paymentId)) return true
  try {
    const existing = getBookings().some((b) => b.razorpayPaymentId === paymentId)
    if (existing) {
      processedPayments.add(paymentId)
      return true
    }
  } catch {
    // Ignore store read issues
  }
  return false
}

export interface ConfirmedPaymentInput {
  bookingId: string
  razorpayOrderId: string
  razorpayPaymentId: string
  paymentMethodUsed: string
  authoritativePricing: PricingBreakdown
  tripSlug: string
  travelDate: string
  fullName: string
  email: string
  phone: string
  age: number | string
  city: string
  specialRequest: string
  travellersRoster: {
    fullName?: string
    age?: number | string
    gender?: string
    phone?: string
    email?: string
  }[]
  sourceTag?: 'verify-payment' | 'webhook'
}

/**
 * Shared idempotent confirmation handler used by both /api/razorpay/verify-payment and /api/razorpay/webhook.
 * Guarantees a payment is confirmed, emailed, and synced to CRM/Sheets at most once.
 */
export async function processConfirmedRazorpayPayment(input: ConfirmedPaymentInput): Promise<{ alreadyProcessed: boolean }> {
  const {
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
    age,
    city,
    specialRequest,
    travellersRoster,
    sourceTag = 'verify-payment',
  } = input

  if (isPaymentAlreadyProcessed(razorpayPaymentId)) {
    return { alreadyProcessed: true }
  }

  // Mark immediately before async I/O to prevent concurrent duplicate processing
  processedPayments.add(razorpayPaymentId)

  const tripTitle = authoritativePricing.tripTitle
  const packageLabel = authoritativePricing.packageLabel
  const totalGuests = authoritativePricing.guests
  const amountPaid = authoritativePricing.amountToPayToday
  const grandTotal = authoritativePricing.grandTotal
  const remainingBalance = authoritativePricing.remainingBalance
  const isFullPayment = authoritativePricing.isFullPayment

  const tasks: Promise<any>[] = []

  // 1. Admin Notification Email
  const adminEmails = getAdminEmails()
  if (adminEmails.length > 0) {
    tasks.push(
      sendEmail({
        to: adminEmails,
        replyTo: email || undefined,
        subject: `💳 [PAID via Razorpay] New Booking: ${tripTitle} (${bookingId}) - ₹${amountPaid.toLocaleString('en-IN')}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
            <div style="text-align: center; margin-bottom: 20px;">
              <span style="display: inline-block; background-color: #10b981; color: #ffffff; padding: 5px 14px; border-radius: 50px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px;">
                ✅ Payment Authenticated & Captured (Razorpay ${paymentMethodUsed}${sourceTag === 'webhook' ? ' • Webhook' : ''})
              </span>
              <h2 style="color: #0b2940; margin: 12px 0 4px; font-size: 22px;">🎉 New Booking Paid!</h2>
              <p style="color: #64748b; font-size: 13px; margin: 0;">Booking Reference: <strong style="color: #00b4d8;">${bookingId}</strong></p>
            </div>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />

            <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 14px; margin-bottom: 16px;">
              <h4 style="margin: 0 0 6px; color: #166534; font-size: 13px; text-transform: uppercase;">Verified Razorpay Transaction</h4>
              <p style="margin: 2px 0; font-size: 13px; color: #15803d;"><strong>Payment ID:</strong> ${razorpayPaymentId}</p>
              <p style="margin: 2px 0; font-size: 13px; color: #15803d;"><strong>Order ID:</strong> ${razorpayOrderId}</p>
              <p style="margin: 2px 0; font-size: 13px; color: #15803d;"><strong>Payment Mode:</strong> ${paymentMethodUsed}</p>
              <p style="margin: 2px 0; font-size: 13px; color: #15803d;"><strong>Amount Captured:</strong> ₹${amountPaid.toLocaleString('en-IN')}</p>
            </div>

            <h3 style="color: #00b4d8; font-size: 14px; margin: 0 0 12px; text-transform: uppercase; letter-spacing: 0.5px;">Trip Details</h3>
            <table style="width: 100%; font-size: 14px; border-collapse: collapse; margin-bottom: 16px;">
              <tr>
                <td style="padding: 6px 0; color: #64748b; width: 160px;"><strong>Trip:</strong></td>
                <td style="padding: 6px 0; color: #0b2940; font-weight: bold; font-size: 16px;">${tripTitle}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Travel Date:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${travelDate}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Package:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${packageLabel}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Travellers:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${totalGuests} Person(s)</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Payment Mode:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${isFullPayment ? 'Full Payment' : 'Advance Booking'}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Amount Paid Online:</strong></td>
                <td style="padding: 6px 0; color: #10b981; font-weight: bold; font-size: 16px;">₹${amountPaid.toLocaleString('en-IN')} (Captured)</td>
              </tr>
              ${
                remainingBalance > 0
                  ? `
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Remaining Balance:</strong></td>
                <td style="padding: 6px 0; color: #e11d48; font-weight: bold;">₹${remainingBalance.toLocaleString('en-IN')} (Due before departure)</td>
              </tr>`
                  : ''
              }
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Total Trip Cost:</strong></td>
                <td style="padding: 6px 0; color: #0b2940; font-weight: bold;">₹${grandTotal.toLocaleString('en-IN')}</td>
              </tr>
            </table>

            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
            <h3 style="color: #00b4d8; font-size: 14px; margin: 0 0 12px; text-transform: uppercase; letter-spacing: 0.5px;">Traveller Information (${travellersRoster.length} Travellers)</h3>
            <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
              <tr>
                <td style="padding: 6px 0; color: #64748b; width: 160px;"><strong>Lead Contact:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${fullName} ${age ? `(Age: ${age})` : ''}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Email:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;"><a href="mailto:${email}" style="color: #00b4d8; text-decoration: none;">${email}</a></td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Phone:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">
                  <a href="tel:${phone}" style="color: #00b4d8; text-decoration: none;">${phone}</a>
                  (<a href="https://wa.me/${phone.replace(/[^\d]/g, '')}" style="color: #10b981; text-decoration: none; font-weight: bold;">WhatsApp</a>)
                </td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Departure City:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${city || 'Not specified'}</td>
              </tr>
              ${
                specialRequest
                  ? `
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Special Notes:</strong></td>
                <td style="padding: 6px 0; color: #0b2940;">${specialRequest}</td>
              </tr>`
                  : ''
              }
            </table>

            ${
              travellersRoster.length > 1
                ? `
            <div style="margin-top: 14px; padding: 12px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
              <h4 style="margin: 0 0 8px; color: #0b2940; font-size: 13px;">All Travellers Roster</h4>
              <ol style="margin: 0; padding-left: 20px; font-size: 13px; color: #334155;">
                ${travellersRoster
                  .map(
                    (t) =>
                      `<li><strong>${t.fullName || 'Guest'}</strong> (${t.gender || 'N/A'}, Age: ${t.age || 'N/A'})</li>`
                  )
                  .join('')}
              </ol>
            </div>`
                : ''
            }
          </div>
        `,
      }).catch((err) => {
        console.error('Razorpay admin email error:', err)
        return { success: false, error: err?.message }
      })
    )
  }

  // 2. Traveller Confirmation Voucher Email
  if (email) {
    tasks.push(
      sendEmail({
        to: email,
        subject: `✈️ Booking Confirmed: ${tripTitle} (${bookingId}) — Travel Tribes`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
            <div style="text-align: center; margin-bottom: 24px;">
              <h1 style="color: #0b2940; font-size: 26px; margin: 0 0 6px;">Travel Tribes</h1>
              <p style="color: #00b4d8; font-weight: bold; font-size: 13px; margin: 0; text-transform: uppercase; letter-spacing: 1px;">Small Groups. Big Adventures.</p>
            </div>
            <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
              <h2 style="color: #166534; font-size: 20px; margin: 0 0 6px;">Payment Successful! You're going on an adventure! 🎉</h2>
              <p style="color: #15803d; font-size: 14px; margin: 0;">
                Hi <strong>${fullName}</strong>, we have received your payment of <strong>₹${amountPaid.toLocaleString('en-IN')}</strong> for <strong>${tripTitle}</strong>.
              </p>
              <div style="margin-top: 14px; display: inline-flex; gap: 12px; flex-wrap: wrap; justify-content: center;">
                <div style="background-color: #ffffff; border: 1px dashed #16a34a; border-radius: 8px; padding: 6px 14px;">
                  <span style="color: #64748b; font-size: 12px;">Booking ID: </span>
                  <strong style="color: #0b2940; font-size: 14px;">${bookingId}</strong>
                </div>
                <div style="background-color: #ffffff; border: 1px dashed #16a34a; border-radius: 8px; padding: 6px 14px;">
                  <span style="color: #64748b; font-size: 12px;">Payment ID: </span>
                  <strong style="color: #0b2940; font-size: 14px;">${razorpayPaymentId}</strong>
                </div>
              </div>
            </div>

            <h3 style="color: #0b2940; font-size: 14px; margin: 0 0 12px; text-transform: uppercase; letter-spacing: 0.5px;">Booking Summary</h3>
            <table style="width: 100%; font-size: 14px; border-collapse: collapse; margin-bottom: 20px;">
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #64748b;"><strong>Trip:</strong></td>
                <td style="padding: 10px 0; color: #0b2940; font-weight: bold; text-align: right;">${tripTitle}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #64748b;"><strong>Departure Date:</strong></td>
                <td style="padding: 10px 0; color: #0b2940; text-align: right;">${travelDate}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #64748b;"><strong>Package:</strong></td>
                <td style="padding: 10px 0; color: #0b2940; text-align: right;">${packageLabel}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #64748b;"><strong>Total Travellers:</strong></td>
                <td style="padding: 10px 0; color: #0b2940; text-align: right;">${totalGuests} Person(s)</td>
              </tr>
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #64748b;"><strong>Total Trip Package:</strong></td>
                <td style="padding: 10px 0; color: #0b2940; font-weight: bold; text-align: right;">₹${grandTotal.toLocaleString('en-IN')}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #166534;"><strong>Amount Paid Online:</strong></td>
                <td style="padding: 10px 0; color: #166534; font-weight: bold; text-align: right;">₹${amountPaid.toLocaleString('en-IN')} (PAID)</td>
              </tr>
              ${
                remainingBalance > 0
                  ? `
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 10px 0; color: #64748b;"><strong>Remaining Balance:</strong></td>
                <td style="padding: 10px 0; color: #e11d48; font-weight: bold; text-align: right;">₹${remainingBalance.toLocaleString('en-IN')} (Due before departure)</td>
              </tr>`
                  : ''
              }
            </table>

            <div style="background-color: #f8fafc; border-radius: 12px; padding: 16px; margin-bottom: 24px; border: 1px solid #e2e8f0;">
              <h4 style="color: #0b2940; font-size: 13px; margin: 0 0 8px; text-transform: uppercase;">What happens next?</h4>
              <ol style="color: #475569; font-size: 13px; line-height: 1.6; margin: 0; padding-left: 18px;">
                <li>Our dedicated Trip Captain will connect with you on WhatsApp within 12-24 hours.</li>
                <li>You will be added to the official batch WhatsApp group 3–5 days prior to departure.</li>
                <li>Packing checklist, flight/train guidance, and stay details will be shared in the group.</li>
              </ol>
            </div>

            <div style="text-align: center; margin: 24px 0;">
              <a href="https://wa.me/919975822023?text=Hi%20Travel%20Tribes,%20I%20have%20completed%20payment%20for%20${encodeURIComponent(tripTitle)}%20(Booking%20ID:%20${bookingId},%20Payment%20ID:%20${razorpayPaymentId}).%20Please%20connect%20with%20me!" style="display: inline-block; background-color: #10b981; color: #ffffff; padding: 12px 24px; border-radius: 50px; font-weight: bold; text-decoration: none; font-size: 14px;">
                💬 Connect with Trip Captain on WhatsApp
              </a>
            </div>

            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <div style="text-align: center; color: #94a3b8; font-size: 12px;">
              <p style="margin: 0 0 4px;">24/7 Helpline: <a href="tel:+919975822023" style="color: #00b4d8; text-decoration: none;">+91 99758 22023</a> | Email: <a href="mailto:hello@traveltribes.in" style="color: #00b4d8; text-decoration: none;">hello@traveltribes.in</a></p>
              <p style="margin: 0; font-weight: bold; color: #0b2940;">Travel Tribes — Tribe hai to vibe hai! 🚀</p>
            </div>
          </div>
        `,
      }).catch((err) => {
        console.error('Razorpay traveller email error:', err)
        return { success: false, error: err?.message }
      })
    )
  }

  // 3. Google Sheets Auto-Sync
  tasks.push(
    appendToGoogleSheet({
      type: 'booking',
      source: `Online Booking (Razorpay${sourceTag === 'webhook' ? ' Webhook' : ''})`,
      bookingId,
      paymentId: razorpayPaymentId,
      orderId: razorpayOrderId,
      fullName,
      email,
      phone,
      age: age || '',
      city: city || '',
      tripTitle,
      travelDates: travelDate,
      packageLabel,
      guests: totalGuests,
      paymentType: isFullPayment ? 'Full Payment' : 'Advance Booking',
      paymentStatus: `PAID (Razorpay - ${paymentMethodUsed})`,
      amountPaid: `₹${amountPaid.toLocaleString('en-IN')}`,
      remainingBalance: `₹${remainingBalance.toLocaleString('en-IN')}`,
      grandTotal: `₹${grandTotal.toLocaleString('en-IN')}`,
      message: specialRequest || '',
      travellersRoster: travellersRoster
        .map((t, i) => `${i + 1}. ${t.fullName || 'Guest'} (${t.gender || 'N/A'}, Age: ${t.age || 'N/A'})`)
        .join('; '),
    }).catch((err) => {
      console.error('Razorpay Google Sheet sync error:', err)
      return { success: false, error: err?.message }
    })
  )

  // 4. Push Confirmed Booking Customer directly to Thrivia CRM Platform
  tasks.push(
    sendLeadToThriviaCRM({
      name: fullName,
      phone,
      email,
      source: `Razorpay Verified Payment (${paymentMethodUsed}${sourceTag === 'webhook' ? ' Webhook' : ''})`,
      tripTitle,
      travelDates: travelDate,
      groupSize: `${totalGuests} Travellers (${packageLabel})`,
      budget: `₹${grandTotal.toLocaleString('en-IN')}`,
      message: `Confirmed Razorpay Booking ${bookingId}! Paid: ₹${amountPaid.toLocaleString('en-IN')} via ${paymentMethodUsed} (Payment ID: ${razorpayPaymentId}). Balance: ₹${remainingBalance.toLocaleString('en-IN')}. ${specialRequest ? `Special Request: ${specialRequest}` : ''}`,
    }).catch((err) => {
      console.error('Thrivia CRM dispatch error:', err)
      return { success: false, error: err?.message }
    })
  )

  // 5. Built-in CRM Store Sync
  try {
    addBooking({
      id: bookingId,
      source: `Online Booking (Razorpay - ${paymentMethodUsed}${sourceTag === 'webhook' ? ' Webhook' : ''})`,
      tripTitle,
      tripSlug: tripSlug || tripTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      date: travelDate || 'Selected Batch',
      fullName,
      email,
      phone,
      age: age ? Number(age) : null,
      city,
      guests: totalGuests,
      sharingType: packageLabel,
      paymentType: isFullPayment ? 'full' : 'advance',
      paymentStatus: isFullPayment ? 'PAID' : 'PARTIAL',
      bookingStatus: 'CONFIRMED',
      totalAmount: grandTotal,
      paidAmount: amountPaid,
      balanceDue: remainingBalance,
      razorpayOrderId,
      razorpayPaymentId,
      specialRequest: specialRequest || undefined,
      couponCode: authoritativePricing.couponCode || undefined,
      note: `Online payment verified via Razorpay (${paymentMethodUsed} - ${razorpayPaymentId}). Paid ₹${amountPaid.toLocaleString('en-IN')}${remainingBalance > 0 ? `, Remaining balance: ₹${remainingBalance.toLocaleString('en-IN')}` : ''}.`,
    })

    addLead({
      fullName,
      email,
      phone,
      source: 'Online Booking (Website)',
      tripTitle,
      tripSlug: tripSlug || tripTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      travelDates: travelDate,
      groupSize: `${totalGuests} Travellers (${packageLabel})`,
      budget: `₹${grandTotal.toLocaleString('en-IN')}`,
      message: specialRequest ? `Special Request: ${specialRequest} (Booking ID: ${bookingId})` : `Confirmed Online Booking ${bookingId}`,
      priority: 'HIGH',
    })
  } catch (crmErr) {
    console.error('CRM sync failed during Razorpay confirmation:', crmErr)
  }

  // Wait briefly (up to 4s) for email/CRM notifications without risking client fetch timeouts
  await Promise.race([
    Promise.allSettled(tasks),
    new Promise((resolve) => setTimeout(resolve, 4000)),
  ])

  return { alreadyProcessed: false }
}
