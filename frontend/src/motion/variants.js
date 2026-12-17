const easeOut = [0.22, 1, 0.36, 1]

export const pageSequence = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.04 },
  },
}

export const panelEntrance = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: easeOut },
  },
}

export const panelStagger = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.1, delayChildren: 0.08 },
  },
}

export const detectedLetter = {
  hidden: { opacity: 0, scale: 0.8 },
  visible: {
    opacity: 1,
    scale: [0.8, 1.05, 1],
    transition: { duration: 0.42, times: [0, 0.68, 1], ease: easeOut },
  },
}

export const sentenceWord = {
  hidden: { opacity: 0, y: 10, filter: 'blur(4px)' },
  visible: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.28, ease: easeOut },
  },
  exit: { opacity: 0, y: -4, transition: { duration: 0.12 } },
}

export const controlMotion = {
  whileHover: { y: -2 },
  whileTap: { scale: 0.96 },
  transition: { duration: 0.14, ease: 'easeOut' },
}

export const monitorPanel = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.24, ease: easeOut } },
  exit: { opacity: 0, y: 8, transition: { duration: 0.16 } },
}

export const scanlineMotion = {
  animate: { y: ['-110%', '420%'] },
  transition: { duration: 8, ease: 'linear', repeat: Infinity },
}
