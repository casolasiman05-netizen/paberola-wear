import crypto from 'crypto';
import type { EWalletProvider } from './types';

const PROVIDER_TO_PAYMONGO: Record<EWalletProvider, string> = {
  GCash: 'gcash',
  Maya: 'paymaya',
  'QR Ph': 'qrph',
};

export function assertTestModeOnly() {
  const secret = process.env.PAYMONGO_SECRET_KEY || '';
  const pub = process.env.PAYMONGO_PUBLIC_KEY || '';
  if (secret.startsWith('sk_live_') || pub.startsWith('pk_live_')) {
    throw new Error('Live PayMongo keys (sk_live_ / pk_live_) are prohibited. Use test keys only.');
  }
}

export function isPayMongoConfigured(): boolean {
  assertTestModeOnly();
  const key = process.env.PAYMONGO_SECRET_KEY;
  return Boolean(key && !key.includes('your_secret_key') && key.startsWith('sk_test_'));
}

export async function createPayMongoCheckoutSession(params: {
  orderId: string;
  amountPhp: number;
  provider: EWalletProvider;
  lineItems: { name: string; quantity: number; amountPhp: number }[];
  successUrl: string;
  cancelUrl: string;
}): Promise<{ checkoutId: string; checkoutUrl: string }> {
  assertTestModeOnly();

  if (!isPayMongoConfigured()) {
    const checkoutId = `cs_test_demo_${params.orderId}`;
    return {
      checkoutId,
      checkoutUrl: `/paymongo-sandbox?orderId=${encodeURIComponent(params.orderId)}&ref=${encodeURIComponent(checkoutId)}&provider=${encodeURIComponent(params.provider)}&amount=${params.amountPhp}`,
    };
  }

  const secretKey = process.env.PAYMONGO_SECRET_KEY!;
  const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;

  const res = await fetch('https://api.paymongo.com/v1/checkout_sessions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({
      data: {
        attributes: {
          billing: { name: 'Celeste Customer' },
          description: `Celeste Order ${params.orderId}`,
          line_items: params.lineItems.map((li) => ({
            currency: 'PHP',
            amount: Math.round(li.amountPhp * 100),
            name: li.name,
            quantity: li.quantity,
          })),
          payment_method_types: [PROVIDER_TO_PAYMONGO[params.provider]],
          reference_number: params.orderId,
          success_url: params.successUrl,
          cancel_url: params.cancelUrl,
          send_email_receipt: false,
          show_description: true,
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`PayMongo error: ${errText}`);
  }

  const json = await res.json();
  return {
    checkoutId: json.data.id,
    checkoutUrl: json.data.attributes.checkout_url,
  };
}

export function verifyPayMongoWebhookSignature(rawBody: string, headerValue: string | null): boolean {
  const secret = process.env.PAYMONGO_WEBHOOK_SECRET;
  if (!secret || secret.includes('your_webhook_secret')) {
    return true; // Local test mode when webhook secret is not set
  }
  if (!headerValue) return false;

  const parts = Object.fromEntries(
    headerValue.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    })
  );
  const timestamp = parts.t;
  const sig = parts.te || parts.li;
  if (!timestamp || !sig) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
