import { useEffect, useRef, useState } from 'react';
import styles from './Popover.module.css';

export default function Popover({ label, title, trigger, className, align = 'left', above, disabled, children }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const button = useRef(null);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const dismiss = event => {
      if (!container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  return <div className={styles.root} ref={container} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }}>
    <button type="button" ref={button} aria-label={label} title={title || label} className={className}
      disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)}>{trigger}</button>
    {open && <div className={styles.content} data-align={align} data-above={above} role="group" aria-label={label}>
      {children(close)}
    </div>}
  </div>;
}
