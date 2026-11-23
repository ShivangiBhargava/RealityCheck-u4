import 'server-only'

import { Buffer } from 'node:buffer'

export const PAYPAL_SANDBOX_API_ORIGIN = 'https://api-m.sandbox.paypal.com'
export const PAYPAL_PAYOUT_SCOPE = 'https://uri.paypal.com/payments/payouts'

type PayPalTokenResponse = {
  access_token?: unknown
  scope?: unknown
}

export class PayPalSandboxConfigurationError extends Error {
  constructor() {
    super('PayPal Sandbox REST app credentials are not configured')
    this.name = 'PayPalSandboxConfigurationError'
  }
}

export class PayPalPayoutPermissionError extends Error {
  constructor() {
    super('The PayPal Sandbox REST app does not have Payouts permission')
    this.name = 'PayPalPayoutPermissionError'
  }
}

export class PayPalOAuthError extends Error {
  constructor(readonly status?: number) {
    super('PayPal Sandbox OAuth token request failed')
    this.name = 'PayPalOAuthError'
  }
}

export function getPayPalSandboxStatus(): 'configured' | 'not_configured' {
  const hasClientId = Boolean(process.env.PAYPAL_SANDBOX_CLIENT_ID?.trim())
  const hasClientSecret = Boolean(process.env.PAYPAL_SANDBOX_CLIENT_SECRET?.trim())
  return hasClientId && hasClientSecret ? 'configured' : 'not_configured'
}

export async function getPayPalAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_SANDBOX_CLIENT_ID?.trim()
  const clientSecret = process.env.PAYPAL_SANDBOX_CLIENT_SECRET?.trim()

  if (!clientId || !clientSecret) {
    throw new PayPalSandboxConfigurationError()
  }

  let response: Response
  try {
    response = await fetch(`${PAYPAL_SANDBOX_API_ORIGIN}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials' }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    })
  } catch {
    throw new PayPalOAuthError()
  }

  const payload = (await response.json().catch(() => null)) as PayPalTokenResponse | null
  if (!response.ok || typeof payload?.access_token !== 'string') {
    throw new PayPalOAuthError(response.status)
  }

  const scopes = typeof payload.scope === 'string' ? payload.scope.split(/\s+/) : []
  if (!scopes.includes(PAYPAL_PAYOUT_SCOPE)) {
    throw new PayPalPayoutPermissionError()
  }

  return payload.access_token
}
