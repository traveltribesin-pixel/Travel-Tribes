'use client'

export function PaymentLogosBar() {
  return (
    <div className="mb-8 flex justify-center">
      <div
        className="inline-flex flex-wrap items-center justify-center gap-4 sm:gap-6 bg-white rounded-2xl px-5 sm:px-7 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.18)] border border-white/20"
        aria-label="Accepted payment methods"
      >
        {/* VISA */}
        <svg viewBox="0 0 64 22" className="h-5 sm:h-6 w-auto" role="img" aria-label="Visa">
          <path d="M8.6 4.2L3.2 4.2L3.1 4.6C7.3 5.7 10.1 8.3 11.2 11.4L10 5.3C9.8 4.5 9.3 4.2 8.6 4.2Z" fill="#F7B600" />
          <text x="11" y="17.5" fill="#1A1F71" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontStyle="italic" fontSize="17" letterSpacing="-0.5">
            VISA
          </text>
        </svg>

        {/* MasterCard */}
        <svg viewBox="0 0 48 30" className="h-6 sm:h-7 w-auto" role="img" aria-label="MasterCard">
          <circle cx="17" cy="15" r="11" fill="#EB001B" />
          <circle cx="31" cy="15" r="11" fill="#F79E1B" fillOpacity="0.9" />
          <text x="24" y="17.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" fontSize="6.2" letterSpacing="-0.2">
            MasterCard
          </text>
        </svg>

        {/* Maestro */}
        <svg viewBox="0 0 48 30" className="h-6 sm:h-7 w-auto" role="img" aria-label="Maestro">
          <circle cx="17" cy="15" r="11" fill="#0099DF" />
          <circle cx="31" cy="15" r="11" fill="#EB001B" fillOpacity="0.9" />
          <text x="24" y="17.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" fontSize="7">
            Maestro
          </text>
        </svg>

        {/* American Express */}
        <svg viewBox="0 0 38 28" className="h-6 sm:h-7 w-auto" role="img" aria-label="American Express">
          <rect x="1" y="2" width="36" height="24" rx="3" fill="#006FCF" />
          <text x="19" y="13" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="5.8" letterSpacing="0.2">
            AMERICAN
          </text>
          <text x="19" y="20.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="5.8" letterSpacing="0.2">
            EXPRESS
          </text>
        </svg>

        {/* ZestMoney */}
        <svg viewBox="0 0 112 24" className="h-5 sm:h-6 w-auto" role="img" aria-label="ZestMoney">
          <circle cx="11" cy="12" r="9" fill="#2BB673" />
          <path d="M7 9.5H15L7.5 14.5H15" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <text x="24" y="16.5" fill="#2BB673" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" fontSize="13.5" letterSpacing="-0.3">
            zest money
          </text>
        </svg>

        {/* PayPal */}
        <svg viewBox="0 0 74 24" className="h-5 sm:h-6 w-auto" role="img" aria-label="PayPal">
          <path d="M9.5 3.5H16.2C19.4 3.5 21 5.1 20.5 8.1C19.9 11.7 17.4 13.5 13.9 13.5H11.5L10.3 20.5H6.5L9.5 3.5Z" fill="#003087" />
          <path d="M13 7.2H18.8C21.6 7.2 23 8.6 22.5 11.2C22 14.3 19.7 15.8 16.6 15.8H14.5L13.5 21.5H10.2L13 7.2Z" fill="#0079C1" fillOpacity="0.92" />
          <text x="25" y="16" fill="#003087" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontStyle="italic" fontSize="12">
            Pay
          </text>
          <text x="47" y="16" fill="#0079C1" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontStyle="italic" fontSize="12">
            Pal
          </text>
        </svg>

        {/* RuPay */}
        <svg viewBox="0 0 74 24" className="h-5 sm:h-6 w-auto" role="img" aria-label="RuPay">
          <text x="2" y="16.5" fill="#1D2B64" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontStyle="italic" fontSize="14" letterSpacing="-0.4">
            RuPay
          </text>
          <polygon points="56,5 63,12 56,19 56,15 59,12 56,9" fill="#F26522" />
          <polygon points="61,5 68,12 61,19 61,15 64,12 61,9" fill="#138808" />
        </svg>

        {/* UPI */}
        <svg viewBox="0 0 68 26" className="h-5 sm:h-6 w-auto" role="img" aria-label="UPI">
          <text x="2" y="16.5" fill="#5B5B5B" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontStyle="italic" fontSize="15.5" letterSpacing="-0.5">
            UPI
          </text>
          <polygon points="40,4 47,11 40,18" fill="#F26522" />
          <polygon points="44,4 51,11 44,18" fill="#138808" />
          <text x="2" y="23.5" fill="#5B5B5B" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" fontSize="4.2" letterSpacing="0.2">
            UNIFIED PAYMENTS INTERFACE
          </text>
        </svg>
      </div>
    </div>
  )
}
