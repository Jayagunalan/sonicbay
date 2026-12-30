/**
 * Sends an order lifecycle event to the n8n Cloud webhook.
 *
 * Never throws: order creation and status updates must succeed even when
 * n8n is unreachable. Env vars are read at call time, after dotenv has run.
 */
export async function notifyOrderStatus({ event, order, customer, previousStatus = null }) {
  try {
    const webhookUrl = process.env.N8N_ORDER_WEBHOOK_URL?.trim();
    const webhookSecret = process.env.N8N_WEBHOOK_SECRET?.trim();

    if (!webhookUrl) {
      console.warn('[n8n] N8N_ORDER_WEBHOOK_URL is not set; skipping notification');
      return { sent: false, reason: 'missing_url' };
    }

    if (!customer?.email) {
      console.warn('[n8n] Customer email is missing; skipping notification');
      return { sent: false, reason: 'missing_email' };
    }

    const items = Array.isArray(order?.items) ? order.items : [];
    const itemsSummary = items
      .map((item) => {
        const name = item.name || item.title || item.product?.name || 'Headphones';
        const qty = item.quantity ?? item.qty ?? 1;
        return `${name} (×${qty})`;
      })
      .join(', ');

    const formattedTotal = new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 0,
    }).format(Number(order?.total ?? order?.totalAmount ?? order?.totalPrice ?? 0));

    const payload = {
      event,
      orderNumber: order?.orderNumber || String(order?._id),
      status: order?.status,
      previousStatus,
      customerName: customer.name || customer.fullName || 'Customer',
      email: customer.email,
      total: formattedTotal,
      itemsSummary,
      paymentMethod: order?.paymentMethod || 'N/A',
      updatedAt: new Date().toISOString(),
    };

    const headers = { 'Content-Type': 'application/json' };
    if (webhookSecret) headers['X-Webhook-Secret'] = webhookSecret;

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      let bodyText = '';
      try {
        bodyText = await res.text();
      } catch {
        bodyText = '';
      }
      const snippet = bodyText.slice(0, 200);
      console.error(`[n8n] Webhook failed (HTTP ${res.status}) for #${payload.orderNumber}: ${snippet}`);
      return { sent: false, reason: 'http_error', status: res.status };
    }

    console.log(`[n8n] ${payload.status} email queued for #${payload.orderNumber} (HTTP ${res.status})`);
    return { sent: true, status: res.status };
  } catch (error) {
    console.error(`[n8n] Webhook failed: ${error?.message || error}`);
    return { sent: false, reason: 'request_failed' };
  }
}

export default notifyOrderStatus;
