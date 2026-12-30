import '../styles/whatsapp.css';

const FALLBACK_MESSAGE =
  "Hi SonicBay! I'm visiting the SonicBay headphone store and would love help choosing headphones, checking INR prices, or tracking an order.";

const DEFAULT_LABEL = 'Chat on WhatsApp';

function WhatsAppIcon() {
  return (
    <svg
      width="27"
      height="27"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.91-7.02zM12.05 20.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c.01 4.54-3.69 8.23-8.23 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.11-.22-.17-.47-.29z" />
    </svg>
  );
}

export default function WhatsAppButton({ productName, priceText, message } = {}) {
  const rawNumber = import.meta.env.VITE_WHATSAPP_NUMBER || '';
  const phone = String(rawNumber).replace(/\D/g, '');
  if (phone.length < 10) return null;

  const defaultMessage = String(import.meta.env.VITE_WHATSAPP_MESSAGE || '').trim();
  const baseMessage = defaultMessage || FALLBACK_MESSAGE;
  const name = String(productName || '').trim();
  const price = String(priceText || '').trim();
  const custom = String(message || '').trim();

  let finalMessage = baseMessage;
  if (name) {
    finalMessage = `Hi SonicBay! I'm interested in ${name}${price ? ` (${price})` : ''} on SonicBay. Could you share more details and availability?`;
  } else if (custom) {
    finalMessage = custom;
  }

  const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(finalMessage)}`;

  return (
    <div className="sb-wa" data-position="bottom-right">
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="sb-wa__link"
        aria-label="Chat with SonicBay on WhatsApp"
      >
        <span className="sb-wa__tooltip" aria-hidden="true">
          {DEFAULT_LABEL}
        </span>
        <span className="sb-wa__circle">
          <WhatsAppIcon />
        </span>
      </a>
    </div>
  );
}
