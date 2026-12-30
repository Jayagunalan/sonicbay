import Icon from './Icon';

export default function EmptyState({ icon = 'filter-off', title, text, action, inline = false }) {
  if (inline) {
    return (
      <div className="empty empty--inline">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Icon name={icon} size={24} className="empty__icon" />
          <div>
            <p className="empty__title">{title}</p>
            {text && <p className="empty__text">{text}</p>}
          </div>
        </div>
        {action}
      </div>
    );
  }

  return (
    <div className="empty">
      <Icon name={icon} size={30} className="empty__icon" />
      <p className="empty__title">{title}</p>
      {text && <p className="empty__text">{text}</p>}
      {action}
    </div>
  );
}
