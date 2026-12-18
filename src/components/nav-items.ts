// The six screens (top nav on desktop, bottom bar on phones) and the secondary pages under "עוד".
export const NAV = [
  { href: '/', label: 'בית', short: 'בית', icon: 'M3 11l9-7 9 7v9H3z' },
  { href: '/w16', label: 'ווינר 16', short: 'ווינר 16', icon: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5' },
  { href: '/line', label: 'ווינר ליין', short: 'ליין', icon: 'M4 18l5-6 4 3 7-9' },
  { href: '/data', label: 'מאגר מידע', short: 'מאגר', icon: 'M4 5h16M4 12h16M4 19h10' },
  { href: '/live', label: 'מחשבון חי', short: 'לייב', icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  { href: '/chat', label: "צ'אט חכם", short: "צ'אט", icon: 'M4 5h16v11H9l-5 4z' },
] as const;

export const MORE = [
  { href: '/learning', label: 'מדידה ולמידה' },
  { href: '/teams', label: 'קבוצות ומפות' },
  { href: '/plan', label: 'תוכנית עבודה' },
] as const;
