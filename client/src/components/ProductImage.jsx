import { useState } from 'react';

/** 560-byte SVG placeholder used whenever a product photo fails to load. */
export const FALLBACK_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23F0EBFF'/%3E%3Cg fill='none' stroke='%23777587' stroke-width='6' stroke-linecap='round'%3E%3Cpath d='M50 108V92a50 50 0 0 1 100 0v16'/%3E%3Crect x='34' y='104' width='24' height='42' rx='10'/%3E%3Crect x='142' y='104' width='24' height='42' rx='10'/%3E%3C/g%3E%3C/svg%3E";

export default function ProductImage({ src, alt = '', className, ...rest }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const resolved = !src || failedSrc === src ? FALLBACK_IMAGE : src;
  return (
    <img
      {...rest}
      className={className}
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (src) setFailedSrc(src);
      }}
    />
  );
}
