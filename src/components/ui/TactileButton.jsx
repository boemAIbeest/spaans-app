import { motion } from 'framer-motion';
import { SPRING } from './motion.js';

/** Knop die voelbaar meegeeft. Met `href` wordt het een link; de vormgeving komt uit de class (btn-primary, btn-plain...). */
export default function TactileButton({ href, type = 'button', disabled, ...props }) {
  const press = disabled ? undefined : { scale: 0.97 };
  if (href !== undefined) return <motion.a href={href} whileTap={press} transition={SPRING} {...props} />;
  return <motion.button type={type} disabled={disabled} whileTap={press} transition={SPRING} {...props} />;
}
