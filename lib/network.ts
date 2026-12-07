import dns from 'dns'
import net from 'net'

let configured = false

/**
 * Forces IPv4-first DNS resolution and tunes Happy Eyeballs timeout so Node 22 fetch/SMTP
 * never hangs with AggregateError ETIMEDOUT in IPv4-only containers (e.g. Render).
 */
export function ensureIpv4First(): void {
  if (configured) return
  configured = true

  try {
    dns.setDefaultResultOrder('ipv4first')
  } catch {
    // Ignore if unsupported
  }

  try {
    if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === 'function') {
      net.setDefaultAutoSelectFamilyAttemptTimeout(500)
    }
  } catch {
    // Ignore if unsupported
  }
}
