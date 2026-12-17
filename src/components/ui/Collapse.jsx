import { AnimatePresence, motion } from 'framer-motion';

const EASE = { duration: 0.28, ease: [0.25, 0.8, 0.3, 1] };

/** Vouwt inhoud open en dicht zonder schok. `as="span"` voor gebruik binnen een knop. */
export default function Collapse({ open, as = 'div', className = '', children, ...props }) {
  const Tag = as === 'span' ? motion.span : motion.div;
  return (
    <AnimatePresence initial={false}>
      {open && (
        // Na het openen weer 'visible', anders worden schaduwen en focusranden afgeknipt.
        <Tag key="inhoud" initial={{ height: 0, opacity: 0, overflow: 'hidden' }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
          exit={{ height: 0, opacity: 0, overflow: 'hidden' }} transition={EASE} className="block" {...props}>
          {as === 'span' ? <span className={`block ${className}`}>{children}</span> : <div className={className}>{children}</div>}
        </Tag>
      )}
    </AnimatePresence>
  );
}
