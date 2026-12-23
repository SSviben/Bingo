import stripe, { Stripe } from 'stripe';
import { env } from '../config';
import {
  CreatePaymentIntentRequest,
  CreatePaymentIntentResponse,
} from '../interfaces';

class StripeService {
  private stripe: Stripe;

  constructor() {
    this.stripe = new stripe(env.stripeSecretKey);
  }

  async createPaymentIntent(
    request: CreatePaymentIntentRequest
  ): Promise<CreatePaymentIntentResponse> {
    const paymentIntent = await this.stripe.paymentIntents.create({
      amount: request.amount,
      currency: request.currency.toLowerCase(),
      automatic_payment_methods: { enabled: true },
      metadata: { ...request.metadata, user_id: request.user_id },
    });

    return {
      client_secret: paymentIntent.client_secret!,
      payment_intent_id: paymentIntent.id,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
    };
  }

  async confirmPayment(paymentIntentId: string) {
    const paymentIntent = await this.stripe.paymentIntents.retrieve(
      paymentIntentId
    );

    if (paymentIntent.status === 'requires_confirmation') {
      const confirmedPaymentIntent = await this.stripe.paymentIntents.confirm(
        paymentIntentId
      );
      return confirmedPaymentIntent;
    }

    return paymentIntent;
  }

  // Throws if the payload was not signed by Stripe with this secret. Requires
  // the raw request body — index.ts mounts express.raw on the webhook path.
  constructWebhookEvent(
    payload: Buffer | string,
    signature: string,
    secret: string
  ): Stripe.Event {
    return this.stripe.webhooks.constructEvent(payload, signature, secret);
  }

  async retrievePaymentIntent(paymentIntentId: string) {
    return this.stripe.paymentIntents.retrieve(paymentIntentId);
  }

  async cancelPaymentIntent(paymentIntentId: string) {
    return this.stripe.paymentIntents.cancel(paymentIntentId);
  }

  async getClientSecret(paymentIntentId: string) {
    const paymentIntent = await this.stripe.paymentIntents.retrieve(
      paymentIntentId
    );

    return {
      client_secret: paymentIntent.client_secret,
      payment_intent_id: paymentIntent.id,
      status: paymentIntent.status,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
    };
  }
}

export const stripeService = new StripeService();
