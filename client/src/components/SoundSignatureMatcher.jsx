import Icon from './Icon';
import { SIGNATURES } from '../data/mockData';
import { formatNumber } from '../utils/formatters';

export default function SoundSignatureMatcher({ signature, onChange, products, onReset }) {
  const counts = SIGNATURES.reduce((acc, item) => {
    acc[item.id] =
      item.id === 'all'
        ? products.length
        : products.filter((product) => product.signature === item.id).length;
    return acc;
  }, {});

  const matches = signature === 'all' ? [] : products.filter((p) => p.signature === signature);
  const top = matches[0];

  return (
    <section className="matcher" aria-label="Match your sound signature">
      <div className="matcher__intro">
        <span className="matcher__icon">
          <Icon name="tune" size={18} />
        </span>
        <div>
          <h2 className="matcher__title">Sound Signature Matcher</h2>
          <p className="matcher__sub">Filter live headphone inventory by acoustic tuning profile</p>
        </div>
      </div>

      <div className="matcher__options" role="group" aria-label="Tuning profiles">
        {SIGNATURES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`matcher__chip${signature === item.id ? ' matcher__chip--active' : ''}`}
            aria-pressed={signature === item.id}
            onClick={() => (item.id === 'all' ? onReset?.() : onChange(item.id))}
          >
            {item.label} ({counts[item.id]})
          </button>
        ))}
      </div>

      <div className="matcher__result">
        {signature === 'all' ? (
          <>
            <Icon name="shield" size={14} />
            <span>
              Showing all <strong>{formatNumber(products.filter((p) => p.stock > 0).length)}</strong> in-stock
              headphones ({formatNumber(counts.all)} total models). Pick a tuning profile to highlight matches.
            </span>
          </>
        ) : (
          <>
            <Icon name="check-circle" size={14} style={{ color: 'var(--in-stock)' }} />
            <span>
              <strong>{formatNumber(matches.length)}</strong> headphones match{' '}
              <strong>{SIGNATURES.find((s) => s.id === signature)?.label}</strong>
              {top ? (
                <>
                  {' '}
                  — top match <strong>{top.name}</strong> at {top.specs?.Impedance || top.connector}
                </>
              ) : null}.
            </span>
          </>
        )}
      </div>
    </section>
  );
}
