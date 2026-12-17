// Eén gevoel voor alle beweging: veert kort na en stuitert niet.
export const SPRING = { type: 'spring', stiffness: 380, damping: 30 };
export const FLIP = { type: 'spring', stiffness: 210, damping: 26 };

/** Ouder en kind voor blokjes die één voor één verschijnen. */
export const stagger = { hidden: {}, shown: { transition: { staggerChildren: 0.035, delayChildren: 0.05 } } };
export const staggerItem = { hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0, transition: SPRING } };
