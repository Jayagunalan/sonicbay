import { useEffect, useState } from 'react';
import { useCatalog } from '../context/CatalogContext';
import { formatNumber } from '../utils/formatters';

export default function TelemetryBar() {
  const { activeProducts } = useCatalog();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const inStock = activeProducts.filter((p) => p.stock > 0).length;

  return (
    <div className="telemetry" role="status" aria-label="Live warehouse inventory">
      <span className="telemetry__item">
        <span className="telemetry__dot" aria-hidden="true" />
        LIVE INVENTORY • {formatNumber(inStock)} HEADPHONE SKUS IN STOCK
      </span>
      <span className="telemetry__item tabular">
        SAME-DAY DISPATCH BEFORE 17:00 IST • {now.toLocaleTimeString('en-IN', { hour12: false })}
      </span>
    </div>
  );
}
