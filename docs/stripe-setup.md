# Stripe Setup Guide

## 1. Create Stripe Account

Go to https://dashboard.stripe.com and create an account (or log in).

## 2. Create Products & Prices

In Stripe Dashboard → **Products** → **Add product**:

| Product Name      | Monthly Price | Annual Price (-10%) |
| ----------------- | ------------- | ------------------- |
| Commeta Basic     | $29/mo        | $300/yr ($25/mo)    |
| Commeta Pro       | $59/mo        | $600/yr ($50/mo)    |
| Commeta Business  | $219/mo       | $2,340/yr ($195/mo) |

For each product:

1. Click **Add product**
2. Name: e.g. "Commeta Basic"
3. Click **Add pricing** → Recurring → Monthly → set price
4. Click **Add another price** → Recurring → Yearly → set price
5. Save

Important:
- Every app plan is paid, including `Basic`
- Every Stripe price used by the app must be a recurring price, not a one-time payment price
- Create three separate Stripe test prices for the authenticated "Test Basic", "Test Pro", and "Test Business" buttons
- If you accidentally configure a one-time price, checkout will now fail fast instead of creating a one-off payment

After creating all products, copy each **Price ID** (starts with `price_`) from the product detail page.

## 3. Configure Environment Variables

Add to your `.env.local`:

```bash
# Stripe keys (from Developers → API Keys)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...

# Stripe Price IDs (from Products → each price)
STRIPE_BASIC_MONTHLY_PRICE_ID=price_...
STRIPE_BASIC_ANNUAL_PRICE_ID=price_...
STRIPE_TEST_BASIC_PRICE_ID=price_...
STRIPE_PRO_MONTHLY_PRICE_ID=price_...
STRIPE_PRO_ANNUAL_PRICE_ID=price_...
STRIPE_TEST_PRO_PRICE_ID=price_...
STRIPE_MAX_MONTHLY_PRICE_ID=price_...
STRIPE_MAX_ANNUAL_PRICE_ID=price_...
STRIPE_TEST_MAX_PRICE_ID=price_...

# Stripe Webhook Secret (from step 4)
STRIPE_WEBHOOK_SECRET=whsec_...
```

Also add to Vercel environment variables for production.

## 4. Create Webhook Endpoint

In Stripe Dashboard → **Developers** → **Webhooks** → **Add endpoint**:

- **URL**: `https://your-domain.com/api/stripe/webhook`
- **Events to listen for**:
  - `checkout.session.completed`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
  - `invoice.payment_failed`

Copy the **Signing secret** (`whsec_...`) and add it as `STRIPE_WEBHOOK_SECRET`.

### Local Development

For local testing, install Stripe CLI:

```bash
brew install stripe/stripe-cli/stripe
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

The CLI will output a webhook signing secret for local use.

## 5. Enable Customer Portal

In Stripe Dashboard → **Settings** → **Billing** → **Customer portal**:

- ✅ Allow customers to update payment methods
- ✅ Allow customers to cancel subscriptions
- ✅ Allow customers to switch plans (upgrade/downgrade)
- Set cancellation policy as desired

## 6. Test the Flow

1. Start your dev server
2. Go to `/settings/billing`
3. Click "Upgrade" on a plan
4. Use Stripe test card: `4242 4242 4242 4242`, any future expiry, any CVC
5. Verify the webhook updates your `users.subscription_plan` in Supabase
6. Verify the sidebar shows the correct plan name

## 7. Go Live

1. Switch from test mode to live mode in Stripe Dashboard
2. Re-create products & prices in live mode
3. Create a new webhook endpoint for production URL
4. Update all environment variables with live keys
5. Deploy to Vercel
