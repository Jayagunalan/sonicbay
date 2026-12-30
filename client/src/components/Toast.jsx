import { useEffect, useRef } from 'react';
import Icon from './Icon';

export default function Toast({ message, onClose, icon = 'check-circle', duration = 3200 }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => onCloseRef.current?.(), duration);
    return () => clearTimeout(timer);
  }, [message, duration]);

  if (!message) return null;
  return (
    <div className="toast" role="status">
      <Icon name={icon} size={16} />
      <span>{message}</span>
    </div>
  );
}
