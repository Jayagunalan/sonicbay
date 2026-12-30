import Icon from './Icon';

export default function RatingStars({ value = 0, size = 14, count, showValue = false }) {
  const rounded = Math.round(Number(value) * 2) / 2;
  return (
    <span className="stars" aria-label={`Rated ${value} out of 5`}>
      {showValue && <span className="pcard__rating-value">{Number(value).toFixed(1)}</span>}
      {[1, 2, 3, 4, 5].map((star) => {
        const fill = rounded >= star;
        const half = !fill && rounded >= star - 0.5;
        return (
          <Icon
            key={star}
            name="star"
            size={size}
            filled={fill}
            style={half ? { opacity: 0.55, fill: 'currentColor' } : undefined}
          />
        );
      })}
      {count !== undefined && <span className="pcard__reviews">({count.toLocaleString('en-IN')})</span>}
    </span>
  );
}
