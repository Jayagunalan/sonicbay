/**
 * Verified SonicBay store-help knowledge documents.
 * Every fact here comes from the SonicBay codebase (product catalog, checkout,
 * order model, auth pages). No personal data, accounts, orders, or secrets.
 */

export const STORE_KNOWLEDGE = [
  {
    slug: 'store-overview',
    title: 'SonicBay store overview',
    category: 'Store Help',
    content:
      'SonicBay is an Indian headphones-only online store priced in Indian Rupees (INR, ₹). The catalog covers over-ear, on-ear, in-ear and bone-conduction headphones with wireless and wired options. You can browse all headphones from the Headphones page, filter by category, brand, connectivity, price, rating and features, and view full specs on each product page.',
  },
  {
    slug: 'headphone-categories',
    title: 'Headphone categories sold by SonicBay',
    category: 'Headphones',
    content:
      'SonicBay sells these headphone categories: Wireless ANC Over-Ear for active noise cancelling and travel; Wired 3.5mm headphones and IEMs (in-ear monitors) for studio and everyday listening; USB-C Digital headphones for phones and laptops without a headphone jack; TWS Earbuds (true wireless earbuds) for compact everyday listening and workouts; Open-Back headphones for spacious audiophile listening at home; Studio Monitor headphones for mixing and recording; Gaming headsets with boom or built-in microphones and spatial audio; Neckband earphones with ANC; and Bone Conduction open-ear headphones for sports and running. You can filter the catalog by these categories on the Headphones page.',
  },
  {
    slug: 'headphone-buying-tips',
    title: 'How to choose headphones and buying tips',
    category: 'Headphones',
    content:
      'Choosing headphones depends on how and where you listen. For commuting, flights and noisy offices, pick wireless ANC over-ear headphones with a long battery life. For calls and gym sessions, TWS earbuds with an IP water-resistance rating and a built-in mic work well. For music production and mixing, choose wired Studio Monitor or Open-Back headphones with a neutral frequency response and the right impedance (32 ohm to 300 ohm). For gaming, look for a dedicated gaming headset with a boom mic and spatial audio. For running and cycling, bone-conduction open-ear headphones keep your ears open to traffic. For wired phones or laptops without a 3.5mm jack, choose USB-C Digital headphones or IEMs. Always check the specs on the product page: driver size, impedance, frequency range, battery or cable and weight.',
  },
  {
    slug: 'payments',
    title: 'Payment methods supported by SonicBay',
    category: 'Payments',
    content:
      'SonicBay accepts three payment methods at checkout: Credit / Debit Card, UPI / Instant Pay, and Cash on Delivery (COD). All prices and order totals are in Indian Rupees (INR). Orders include an 18% GST tax line where applicable. Card and UPI payments are marked paid after checkout; Cash on Delivery orders stay pending for payment until delivery.',
  },
  {
    slug: 'shipping-and-delivery',
    title: 'Shipping fees and delivery options',
    category: 'Shipping',
    content:
      'SonicBay offers Standard Delivery and Express 1-Day Air at a ₹149 fee, and shipping is free when your order total reaches ₹1,499 or more. Express 1-Day Air arrives the next day by 8 PM. Same-Day Courier is available at a ₹199 fee and arrives the same day between 5 PM and 9 PM. Checkout also adds 18% GST tax on the order where applicable.',
  },
  {
    slug: 'coupons-and-discounts',
    title: 'Promo codes and discounts',
    category: 'Payments',
    content:
      'You can apply a promo code in the cart or at checkout. SonicBay promo codes such as AUDIO10 give 10% off the subtotal, capped at ₹5,000, and the code AUDIO20 is also available with the same 10% discount pattern. Each code has its own minimum order amount and expiry, so enter the code in the cart to see the exact discount before placing the order. Product page prices and MRP already show any running discount in INR.',
  },
  {
    slug: 'order-statuses',
    title: 'The six order statuses and what they mean',
    category: 'Orders',
    content:
      'Every SonicBay order moves through these six statuses: Pending (order placed, waiting to be confirmed), Processing (payment confirmed and the warehouse is packing the items), Shipped (handed to the courier; a tracking number may be added), Out for Delivery (with the delivery partner and arriving soon), Delivered (received by the customer), and Cancelled (order cancelled; any charge is refunded to the original payment method). Unshipped orders can be cancelled from the Orders page; orders that are already shipped or delivered cannot be cancelled.',
  },
  {
    slug: 'order-tracking',
    title: 'How to track an order',
    category: 'Orders',
    content:
      'This assistant cannot read your live personal orders, so it never guesses an order status or tracking number. To check a SonicBay order, sign in and open the Orders page in your SonicBay account, where each order shows its current status, status history and tracking number. If you need urgent help with a specific order, tap the WhatsApp button at the bottom-right corner of the site to reach the SonicBay support team with your order number.',
  },
  {
    slug: 'account-sign-in',
    title: 'Sign in to a SonicBay account',
    category: 'Account',
    content:
      'To sign in, open the Sign In page at /login and enter your registered email address and password. New customer accounts need administrator approval before the first sign-in. Approved customers use the same /login page. Approved administrators can sign in at /login to use the storefront with their admin account, or use the Admin Login page at /admin/login for the admin dashboard. If your account is pending or denied, ask an administrator to review your account request.',
  },
  {
    slug: 'account-registration',
    title: 'Create a new SonicBay account',
    category: 'Account',
    content:
      'To create an account, open the Create Account page and fill in your name, email address, phone number and a strong password. The password checklist requires at least 8 characters with uppercase, lowercase, a number and a special character. After you submit the form, your account is in pending status until an administrator approves it; you will be notified when it is approved. Indian mobile numbers use the +91 country code and must be a 10-digit number starting with 6, 7, 8 or 9.',
  },
  {
    slug: 'account-forgot-password',
    title: 'Forgot password',
    category: 'Account',
    content:
      'If you forgot your password, open the Sign In page and click Forgot Password. Enter your registered email address and SonicBay sends a password reset link to that email. Open the link and set a new password that passes the password checklist. Reset links expire after a short time and can be used only once; request a new link if the old one expires.',
  },
  {
    slug: 'account-address-and-phone',
    title: 'Phone number and shipping address rules',
    category: 'Account',
    content:
      'SonicBay stores phone numbers in Indian format with the +91 country code, and the 10-digit mobile number must start with 6, 7, 8 or 9. You can save and edit shipping addresses in your account, including full name, phone number, street address, city, state, PIN code and a label such as Home or Office. One saved address can be marked as the default address for faster checkout.',
  },
  {
    slug: 'live-stock-and-order-help',
    title: 'Live stock, account and order lookups',
    category: 'Store Help',
    content:
      'This assistant answers only from the public SonicBay catalog and store-help information. It cannot look up live stock counts for a specific variant, change prices, approve accounts, read your personal orders, emails, phone numbers or addresses, or promise warranties and discounts. For live stock, a specific order, account approval or any personal request, sign in and check the relevant page (product page, Orders page or account settings) or tap the WhatsApp button at the bottom-right of the site to contact SonicBay support.',
  },
];

export default STORE_KNOWLEDGE;
