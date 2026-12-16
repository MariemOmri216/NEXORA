import Stripe from 'stripe';

let stripeClient: Stripe | null = null;

/** Stripe Checkout is enabled only when a secret key is configured. Otherwise NEXORA stays in clearly-labelled demo mode. */
export function isStripeEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim().length > 0);
}

export function getStripe(): Stripe {
  if (!isStripeEnabled()) throw new Error('Stripe is not configured.');
  if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY!.trim());
  return stripeClient;
}

export function appUrl(): string {
  return (process.env.APP_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
}
