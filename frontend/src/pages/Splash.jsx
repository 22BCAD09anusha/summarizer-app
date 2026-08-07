import { motion } from "framer-motion";
import "./Splash.css";

const lines = [
  "In the beginning there was a wall of text.",
  "Paragraphs stacked on paragraphs, unread and unloved.",
  "Every video buried an idea inside an hour of footage.",
  "Every report hid a decision inside forty pages.",
];

export default function Splash() {
  return (
    <div className="splash">
      <div className="splash__lines" aria-hidden="true">
        {lines.map((line, i) => (
          <motion.p
            key={i}
            className="splash__line"
            initial={{ opacity: 0, x: -12, filter: "blur(2px)" }}
            animate={{
              opacity: [0, 1, 1, 0],
              x: [-12, 0, 0, 40],
              filter: ["blur(2px)", "blur(0px)", "blur(0px)", "blur(3px)"],
            }}
            transition={{
              duration: 1.6,
              delay: i * 0.28,
              ease: "easeInOut",
            }}
          >
            {line}
          </motion.p>
        ))}
      </div>

      <motion.div
        className="splash__core"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.5, duration: 0.6, ease: "easeOut" }}
      >
        <motion.div
          className="splash__ring"
          animate={{ rotate: 360 }}
          transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
        />
        <span className="splash__wordmark display">Distill</span>
      </motion.div>

      <motion.p
        className="splash__tagline"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 2.0, duration: 0.5 }}
      >
        Every text, PDF and video — reduced to what matters.
      </motion.p>
    </div>
  );
}
