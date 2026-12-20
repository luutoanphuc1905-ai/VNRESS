export interface GradientTheme {
  id: string;
  /** Vibrant multi-stop gradient for the icon square/badge (always pairs with white icon). */
  iconBg: string;
  /** Subtle colored shadow under the icon tile. */
  iconShadow: string;
  /** Top accent bar / ribbon across cards and workspace panels. */
  accentBar: string;
  /** Soft multi-color gradient wash for card surfaces (light & dark mode safe). */
  cardBg: string;
  /** Soft hover border tint. */
  hoverBorder: string;
  /** Text accent color matching the gradient hue. */
  textAccent: string;
  /** Richer multi-stop gradient banner for ToolWorkspace and Category headers. */
  bannerBg: string;
  /** Decorative radial/orb glow color inside hero banners. */
  orbA: string;
  orbB: string;
  /** Active pill/tab gradient (white text). */
  activePill: string;
  /** Soft tint for small inline chips/dots. */
  softChip: string;
}

const PRESETS = {
  sunset: {
    id: 'sunset',
    iconBg: 'bg-gradient-to-br from-rose-500 via-orange-500 to-amber-400',
    iconShadow: 'shadow-md shadow-orange-500/30',
    accentBar: 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400',
    cardBg: 'bg-gradient-to-br from-rose-50/90 via-white to-amber-50/80 dark:from-rose-950/35 dark:via-slate-900 dark:to-amber-950/25',
    hoverBorder: 'hover:border-orange-400/80 dark:hover:border-orange-400/60',
    textAccent: 'text-orange-600 dark:text-orange-400',
    bannerBg: 'bg-gradient-to-r from-rose-500/12 via-orange-400/10 to-amber-400/15 dark:from-rose-500/20 dark:via-orange-500/12 dark:to-amber-500/15',
    orbA: 'bg-rose-400/30 dark:bg-rose-500/25',
    orbB: 'bg-amber-400/30 dark:bg-amber-500/20',
    activePill: 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm shadow-orange-500/30',
    softChip: 'bg-orange-100/80 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
  },
  berry: {
    id: 'berry',
    iconBg: 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-rose-500',
    iconShadow: 'shadow-md shadow-pink-500/30',
    accentBar: 'bg-gradient-to-r from-fuchsia-500 via-pink-500 to-rose-500',
    cardBg: 'bg-gradient-to-br from-fuchsia-50/90 via-white to-rose-50/80 dark:from-fuchsia-950/35 dark:via-slate-900 dark:to-rose-950/25',
    hoverBorder: 'hover:border-pink-400/80 dark:hover:border-pink-400/60',
    textAccent: 'text-pink-600 dark:text-pink-400',
    bannerBg: 'bg-gradient-to-r from-fuchsia-500/12 via-pink-500/10 to-rose-500/15 dark:from-fuchsia-500/20 dark:via-pink-500/12 dark:to-rose-500/15',
    orbA: 'bg-fuchsia-400/30 dark:bg-fuchsia-500/25',
    orbB: 'bg-rose-400/30 dark:bg-rose-500/20',
    activePill: 'bg-gradient-to-r from-fuchsia-500 to-rose-500 text-white shadow-sm shadow-pink-500/30',
    softChip: 'bg-pink-100/80 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300',
  },
  ruby: {
    id: 'ruby',
    iconBg: 'bg-gradient-to-br from-red-500 via-rose-500 to-pink-500',
    iconShadow: 'shadow-md shadow-rose-500/30',
    accentBar: 'bg-gradient-to-r from-red-500 via-rose-500 to-pink-500',
    cardBg: 'bg-gradient-to-br from-red-50/85 via-white to-pink-50/80 dark:from-red-950/35 dark:via-slate-900 dark:to-pink-950/25',
    hoverBorder: 'hover:border-rose-400/80 dark:hover:border-rose-400/60',
    textAccent: 'text-rose-600 dark:text-rose-400',
    bannerBg: 'bg-gradient-to-r from-red-500/12 via-rose-500/10 to-pink-500/15 dark:from-red-500/20 dark:via-rose-500/12 dark:to-pink-500/15',
    orbA: 'bg-red-400/30 dark:bg-red-500/25',
    orbB: 'bg-pink-400/30 dark:bg-pink-500/20',
    activePill: 'bg-gradient-to-r from-red-500 to-rose-500 text-white shadow-sm shadow-rose-500/30',
    softChip: 'bg-rose-100/80 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  ocean: {
    id: 'ocean',
    iconBg: 'bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-400',
    iconShadow: 'shadow-md shadow-cyan-500/30',
    accentBar: 'bg-gradient-to-r from-sky-500 via-cyan-500 to-teal-400',
    cardBg: 'bg-gradient-to-br from-sky-50/90 via-white to-teal-50/80 dark:from-sky-950/35 dark:via-slate-900 dark:to-teal-950/25',
    hoverBorder: 'hover:border-cyan-400/80 dark:hover:border-cyan-400/60',
    textAccent: 'text-cyan-700 dark:text-cyan-400',
    bannerBg: 'bg-gradient-to-r from-sky-500/12 via-cyan-500/10 to-teal-400/15 dark:from-sky-500/20 dark:via-cyan-500/12 dark:to-teal-500/15',
    orbA: 'bg-sky-400/30 dark:bg-sky-500/25',
    orbB: 'bg-teal-400/30 dark:bg-teal-500/20',
    activePill: 'bg-gradient-to-r from-sky-500 to-teal-500 text-white shadow-sm shadow-cyan-500/30',
    softChip: 'bg-cyan-100/80 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
  },
  indigo: {
    id: 'indigo',
    iconBg: 'bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400',
    iconShadow: 'shadow-md shadow-indigo-500/30',
    accentBar: 'bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400',
    cardBg: 'bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/80 dark:from-indigo-950/35 dark:via-slate-900 dark:to-sky-950/25',
    hoverBorder: 'hover:border-indigo-400/80 dark:hover:border-indigo-400/60',
    textAccent: 'text-indigo-600 dark:text-indigo-400',
    bannerBg: 'bg-gradient-to-r from-indigo-500/12 via-blue-500/10 to-cyan-400/15 dark:from-indigo-500/22 dark:via-blue-500/12 dark:to-cyan-500/15',
    orbA: 'bg-indigo-400/30 dark:bg-indigo-500/25',
    orbB: 'bg-cyan-400/30 dark:bg-cyan-500/20',
    activePill: 'bg-gradient-to-r from-indigo-500 to-blue-500 text-white shadow-sm shadow-indigo-500/30',
    softChip: 'bg-indigo-100/80 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  },
  violet: {
    id: 'violet',
    iconBg: 'bg-gradient-to-br from-violet-600 via-purple-500 to-fuchsia-500',
    iconShadow: 'shadow-md shadow-violet-500/30',
    accentBar: 'bg-gradient-to-r from-violet-600 via-purple-500 to-fuchsia-500',
    cardBg: 'bg-gradient-to-br from-violet-50/90 via-white to-fuchsia-50/80 dark:from-violet-950/35 dark:via-slate-900 dark:to-fuchsia-950/25',
    hoverBorder: 'hover:border-violet-400/80 dark:hover:border-violet-400/60',
    textAccent: 'text-violet-600 dark:text-violet-400',
    bannerBg: 'bg-gradient-to-r from-violet-500/12 via-purple-500/10 to-fuchsia-500/15 dark:from-violet-500/22 dark:via-purple-500/14 dark:to-fuchsia-500/15',
    orbA: 'bg-violet-400/30 dark:bg-violet-500/25',
    orbB: 'bg-fuchsia-400/30 dark:bg-fuchsia-500/20',
    activePill: 'bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white shadow-sm shadow-violet-500/30',
    softChip: 'bg-violet-100/80 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  },
  emerald: {
    id: 'emerald',
    iconBg: 'bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500',
    iconShadow: 'shadow-md shadow-emerald-500/30',
    accentBar: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500',
    cardBg: 'bg-gradient-to-br from-emerald-50/90 via-white to-cyan-50/80 dark:from-emerald-950/35 dark:via-slate-900 dark:to-cyan-950/25',
    hoverBorder: 'hover:border-emerald-400/80 dark:hover:border-emerald-400/60',
    textAccent: 'text-emerald-700 dark:text-emerald-400',
    bannerBg: 'bg-gradient-to-r from-emerald-500/12 via-teal-500/10 to-cyan-500/15 dark:from-emerald-500/20 dark:via-teal-500/12 dark:to-cyan-500/15',
    orbA: 'bg-emerald-400/30 dark:bg-emerald-500/25',
    orbB: 'bg-cyan-400/30 dark:bg-cyan-500/20',
    activePill: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-500/30',
    softChip: 'bg-emerald-100/80 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  amber: {
    id: 'amber',
    iconBg: 'bg-gradient-to-br from-amber-400 via-orange-500 to-red-500',
    iconShadow: 'shadow-md shadow-amber-500/30',
    accentBar: 'bg-gradient-to-r from-amber-400 via-orange-500 to-red-500',
    cardBg: 'bg-gradient-to-br from-amber-50/95 via-white to-orange-50/80 dark:from-amber-950/35 dark:via-slate-900 dark:to-orange-950/25',
    hoverBorder: 'hover:border-amber-400/80 dark:hover:border-amber-400/60',
    textAccent: 'text-amber-700 dark:text-amber-400',
    bannerBg: 'bg-gradient-to-r from-amber-400/15 via-orange-500/10 to-red-500/12 dark:from-amber-500/20 dark:via-orange-500/14 dark:to-red-500/15',
    orbA: 'bg-amber-400/35 dark:bg-amber-500/25',
    orbB: 'bg-orange-400/30 dark:bg-orange-500/20',
    activePill: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/30',
    softChip: 'bg-amber-100/80 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  lime: {
    id: 'lime',
    iconBg: 'bg-gradient-to-br from-lime-500 via-emerald-500 to-teal-500',
    iconShadow: 'shadow-md shadow-lime-500/30',
    accentBar: 'bg-gradient-to-r from-lime-500 via-emerald-500 to-teal-500',
    cardBg: 'bg-gradient-to-br from-lime-50/90 via-white to-emerald-50/80 dark:from-lime-950/30 dark:via-slate-900 dark:to-emerald-950/25',
    hoverBorder: 'hover:border-lime-400/80 dark:hover:border-lime-400/60',
    textAccent: 'text-emerald-700 dark:text-lime-400',
    bannerBg: 'bg-gradient-to-r from-lime-500/12 via-emerald-500/10 to-teal-500/15 dark:from-lime-500/18 dark:via-emerald-500/14 dark:to-teal-500/15',
    orbA: 'bg-lime-400/30 dark:bg-lime-500/20',
    orbB: 'bg-emerald-400/30 dark:bg-emerald-500/20',
    activePill: 'bg-gradient-to-r from-lime-500 to-emerald-500 text-white shadow-sm shadow-emerald-500/30',
    softChip: 'bg-lime-100/80 text-emerald-700 dark:bg-lime-500/20 dark:text-lime-300',
  },
  sapphire: {
    id: 'sapphire',
    iconBg: 'bg-gradient-to-br from-blue-600 via-indigo-500 to-violet-500',
    iconShadow: 'shadow-md shadow-blue-500/30',
    accentBar: 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500',
    cardBg: 'bg-gradient-to-br from-blue-50/90 via-white to-violet-50/80 dark:from-blue-950/35 dark:via-slate-900 dark:to-violet-950/25',
    hoverBorder: 'hover:border-blue-400/80 dark:hover:border-blue-400/60',
    textAccent: 'text-blue-600 dark:text-blue-400',
    bannerBg: 'bg-gradient-to-r from-blue-500/12 via-indigo-500/10 to-violet-500/15 dark:from-blue-500/22 dark:via-indigo-500/14 dark:to-violet-500/15',
    orbA: 'bg-blue-400/30 dark:bg-blue-500/25',
    orbB: 'bg-violet-400/30 dark:bg-violet-500/20',
    activePill: 'bg-gradient-to-r from-blue-600 to-violet-500 text-white shadow-sm shadow-blue-500/30',
    softChip: 'bg-blue-100/80 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  },
  aurora: {
    id: 'aurora',
    iconBg: 'bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600',
    iconShadow: 'shadow-md shadow-blue-500/30',
    accentBar: 'bg-gradient-to-r from-teal-400 via-blue-500 to-purple-600',
    cardBg: 'bg-gradient-to-br from-teal-50/85 via-blue-50/50 to-purple-50/80 dark:from-teal-950/30 dark:via-slate-900 dark:to-purple-950/30',
    hoverBorder: 'hover:border-blue-400/80 dark:hover:border-purple-400/60',
    textAccent: 'text-blue-700 dark:text-sky-400',
    bannerBg: 'bg-gradient-to-r from-teal-400/15 via-blue-500/12 to-purple-500/15 dark:from-teal-500/20 dark:via-blue-500/16 dark:to-purple-500/20',
    orbA: 'bg-teal-400/30 dark:bg-teal-500/25',
    orbB: 'bg-purple-400/30 dark:bg-purple-500/25',
    activePill: 'bg-gradient-to-r from-teal-500 via-blue-500 to-purple-600 text-white shadow-sm shadow-blue-500/30',
    softChip: 'bg-sky-100/80 text-blue-700 dark:bg-blue-500/20 dark:text-sky-300',
  },
  flamingo: {
    id: 'flamingo',
    iconBg: 'bg-gradient-to-br from-pink-500 via-rose-400 to-orange-400',
    iconShadow: 'shadow-md shadow-rose-500/30',
    accentBar: 'bg-gradient-to-r from-pink-500 via-rose-400 to-orange-400',
    cardBg: 'bg-gradient-to-br from-pink-50/90 via-white to-orange-50/80 dark:from-pink-950/35 dark:via-slate-900 dark:to-orange-950/25',
    hoverBorder: 'hover:border-rose-400/80 dark:hover:border-rose-400/60',
    textAccent: 'text-rose-600 dark:text-rose-300',
    bannerBg: 'bg-gradient-to-r from-pink-500/12 via-rose-400/12 to-orange-400/15 dark:from-pink-500/20 dark:via-rose-500/14 dark:to-orange-500/15',
    orbA: 'bg-pink-400/30 dark:bg-pink-500/25',
    orbB: 'bg-orange-300/35 dark:bg-orange-500/20',
    activePill: 'bg-gradient-to-r from-pink-500 to-orange-400 text-white shadow-sm shadow-rose-500/30',
    softChip: 'bg-rose-100/80 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  candy: {
    id: 'candy',
    iconBg: 'bg-gradient-to-br from-purple-500 via-pink-500 to-amber-400',
    iconShadow: 'shadow-md shadow-pink-500/30',
    accentBar: 'bg-gradient-to-r from-purple-500 via-pink-500 to-amber-400',
    cardBg: 'bg-gradient-to-br from-purple-50/85 via-pink-50/50 to-amber-50/80 dark:from-purple-950/35 dark:via-slate-900 dark:to-amber-950/25',
    hoverBorder: 'hover:border-pink-400/80 dark:hover:border-pink-400/60',
    textAccent: 'text-purple-700 dark:text-pink-400',
    bannerBg: 'bg-gradient-to-r from-purple-500/12 via-pink-500/12 to-amber-400/15 dark:from-purple-500/22 dark:via-pink-500/14 dark:to-amber-500/15',
    orbA: 'bg-purple-400/30 dark:bg-purple-500/25',
    orbB: 'bg-amber-400/30 dark:bg-amber-500/20',
    activePill: 'bg-gradient-to-r from-purple-500 via-pink-500 to-amber-400 text-white shadow-sm shadow-pink-500/30',
    softChip: 'bg-fuchsia-100/80 text-fuchsia-700 dark:bg-fuchsia-500/20 dark:text-fuchsia-300',
  },
  lagoon: {
    id: 'lagoon',
    iconBg: 'bg-gradient-to-br from-cyan-500 via-teal-500 to-emerald-400',
    iconShadow: 'shadow-md shadow-teal-500/30',
    accentBar: 'bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-400',
    cardBg: 'bg-gradient-to-br from-cyan-50/90 via-white to-emerald-50/80 dark:from-cyan-950/35 dark:via-slate-900 dark:to-emerald-950/25',
    hoverBorder: 'hover:border-teal-400/80 dark:hover:border-teal-400/60',
    textAccent: 'text-teal-700 dark:text-teal-400',
    bannerBg: 'bg-gradient-to-r from-cyan-500/12 via-teal-500/10 to-emerald-400/15 dark:from-cyan-500/20 dark:via-teal-500/12 dark:to-emerald-500/15',
    orbA: 'bg-cyan-400/30 dark:bg-cyan-500/25',
    orbB: 'bg-emerald-400/30 dark:bg-emerald-500/20',
    activePill: 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-white shadow-sm shadow-teal-500/30',
    softChip: 'bg-teal-100/80 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300',
  },
  cobalt: {
    id: 'cobalt',
    iconBg: 'bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-600',
    iconShadow: 'shadow-md shadow-blue-600/30',
    accentBar: 'bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600',
    cardBg: 'bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/85 dark:from-sky-950/35 dark:via-slate-900 dark:to-indigo-950/30',
    hoverBorder: 'hover:border-sky-400/80 dark:hover:border-sky-400/60',
    textAccent: 'text-blue-700 dark:text-sky-400',
    bannerBg: 'bg-gradient-to-r from-sky-500/12 via-blue-500/12 to-indigo-500/15 dark:from-sky-500/20 dark:via-blue-500/16 dark:to-indigo-500/20',
    orbA: 'bg-sky-400/30 dark:bg-sky-500/25',
    orbB: 'bg-indigo-400/30 dark:bg-indigo-500/25',
    activePill: 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm shadow-blue-500/30',
    softChip: 'bg-sky-100/80 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  },
  gold: {
    id: 'gold',
    iconBg: 'bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-500',
    iconShadow: 'shadow-md shadow-amber-500/30',
    accentBar: 'bg-gradient-to-r from-yellow-400 via-amber-500 to-orange-500',
    cardBg: 'bg-gradient-to-br from-yellow-50/90 via-white to-orange-50/75 dark:from-yellow-950/25 dark:via-slate-900 dark:to-orange-950/25',
    hoverBorder: 'hover:border-amber-400/80 dark:hover:border-amber-400/60',
    textAccent: 'text-amber-700 dark:text-amber-400',
    bannerBg: 'bg-gradient-to-r from-yellow-400/15 via-amber-500/12 to-orange-500/12 dark:from-yellow-500/18 dark:via-amber-500/15 dark:to-orange-500/15',
    orbA: 'bg-yellow-400/35 dark:bg-yellow-500/20',
    orbB: 'bg-orange-400/30 dark:bg-orange-500/20',
    activePill: 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white shadow-sm shadow-amber-500/30',
    softChip: 'bg-amber-100/80 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  mintSky: {
    id: 'mintSky',
    iconBg: 'bg-gradient-to-br from-emerald-400 via-cyan-500 to-blue-500',
    iconShadow: 'shadow-md shadow-cyan-500/30',
    accentBar: 'bg-gradient-to-r from-emerald-400 via-cyan-500 to-blue-500',
    cardBg: 'bg-gradient-to-br from-emerald-50/90 via-cyan-50/45 to-blue-50/80 dark:from-emerald-950/30 dark:via-slate-900 dark:to-blue-950/25',
    hoverBorder: 'hover:border-cyan-400/80 dark:hover:border-cyan-400/60',
    textAccent: 'text-cyan-700 dark:text-cyan-400',
    bannerBg: 'bg-gradient-to-r from-emerald-400/15 via-cyan-500/10 to-blue-500/15 dark:from-emerald-500/18 dark:via-cyan-500/14 dark:to-blue-500/18',
    orbA: 'bg-emerald-400/30 dark:bg-emerald-500/22',
    orbB: 'bg-blue-400/30 dark:bg-blue-500/22',
    activePill: 'bg-gradient-to-r from-emerald-500 to-blue-500 text-white shadow-sm shadow-cyan-500/30',
    softChip: 'bg-cyan-100/80 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
  },
  orchid: {
    id: 'orchid',
    iconBg: 'bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500',
    iconShadow: 'shadow-md shadow-purple-500/30',
    accentBar: 'bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500',
    cardBg: 'bg-gradient-to-br from-indigo-50/85 via-purple-50/50 to-pink-50/80 dark:from-indigo-950/35 dark:via-slate-900 dark:to-pink-950/25',
    hoverBorder: 'hover:border-purple-400/80 dark:hover:border-purple-400/60',
    textAccent: 'text-purple-700 dark:text-purple-400',
    bannerBg: 'bg-gradient-to-r from-indigo-500/12 via-purple-500/12 to-pink-500/15 dark:from-indigo-500/22 dark:via-purple-500/16 dark:to-pink-500/18',
    orbA: 'bg-purple-400/30 dark:bg-purple-500/25',
    orbB: 'bg-pink-400/30 dark:bg-pink-500/20',
    activePill: 'bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white shadow-sm shadow-purple-500/30',
    softChip: 'bg-purple-100/80 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
  },
} satisfies Record<string, GradientTheme>;

const PRESET_LIST = Object.values(PRESETS);

export const CATEGORY_THEMES: Record<string, GradientTheme> = {
  'pdf-tools': PRESETS.sunset,
  'image-tools': PRESETS.berry,
  'text-tools': PRESETS.ocean,
  calculators: PRESETS.emerald,
  'business-office': PRESETS.indigo,
  'qr-utilities': PRESETS.violet,
  'video-audio': PRESETS.flamingo,
  'ai-writing': PRESETS.candy,
  design: PRESETS.orchid,
  developer: PRESETS.cobalt,
  'marketing-seo': PRESETS.amber,
  education: PRESETS.mintSky,
};

export const TOOL_THEMES: Record<string, GradientTheme> = {
  // 1. PDF & Tài liệu (12) — vivid warm, ruby, coral, violet, sunset hues
  'merge-pdf': PRESETS.sunset,
  'split-pdf': PRESETS.ruby,
  'compress-pdf': PRESETS.amber,
  'pdf-to-word': PRESETS.cobalt,
  'word-to-pdf': PRESETS.indigo,
  'jpg-to-pdf': PRESETS.flamingo,
  'pdf-to-jpg': PRESETS.berry,
  'rotate-pdf': PRESETS.mintSky,
  'delete-pdf-pages': PRESETS.candy,
  'page-numbers-pdf': PRESETS.violet,
  'watermark-pdf': PRESETS.aurora,
  'protect-pdf': PRESETS.gold,

  // 2. Hình ảnh (10) — rich berry, candy, aurora, orchid, ocean hues
  'compress-image': PRESETS.berry,
  'resize-image': PRESETS.ocean,
  'jpg-to-png': PRESETS.orchid,
  'png-to-jpg': PRESETS.sunset,
  'convert-webp': PRESETS.lagoon,
  'crop-image': PRESETS.lime,
  'rotate-image': PRESETS.sapphire,
  'merge-images': PRESETS.candy,
  'avatar-maker': PRESETS.flamingo,
  'remove-background': PRESETS.aurora,

  // 3. Văn bản (8) — crisp cyan, cobalt, violet, emerald, mint hues
  'word-counter': PRESETS.ocean,
  'character-counter': PRESETS.indigo,
  'case-converter': PRESETS.violet,
  'remove-extra-spaces': PRESETS.mintSky,
  'remove-duplicate-lines': PRESETS.ruby,
  'sort-lines': PRESETS.emerald,
  'lorem-ipsum-generator': PRESETS.orchid,
  'text-compare': PRESETS.amber,

  // 4. Tính toán (8) — fresh emerald, lime, gold, sapphire, sunset hues
  'percentage-calculator': PRESETS.emerald,
  'loan-calculator': PRESETS.cobalt,
  'installment-calculator': PRESETS.indigo,
  'age-calculator': PRESETS.flamingo,
  'date-difference': PRESETS.ocean,
  'electricity-bill-calculator': PRESETS.gold,
  'vat-calculator': PRESETS.lime,
  'discount-calculator': PRESETS.sunset,

  // 5. Kinh doanh & Dữ liệu (7) — executive indigo, aurora, berry, emerald hues
  'profit-calculator': PRESETS.emerald,
  'selling-price-calculator': PRESETS.amber,
  'quote-generator': PRESETS.sapphire,
  'invoice-pdf-generator': PRESETS.berry,
  'csv-to-excel': PRESETS.lime,
  'excel-to-csv': PRESETS.lagoon,
  'json-csv-converter': PRESETS.orchid,

  // 6. QR & Tiện ích (5) — electric violet, candy, cyan, ruby, gold hues
  'qr-website': PRESETS.violet,
  'qr-wifi': PRESETS.ocean,
  'qr-text': PRESETS.mintSky,
  'qr-vcard': PRESETS.flamingo,
  'random-password-generator': PRESETS.candy,
  'smart-tasks': PRESETS.aurora,

  // 7. Essential OnlineTools-inspired additions (8)
  'find-replace-text': PRESETS.violet,
  'text-list-shuffler': PRESETS.candy,
  'json-formatter': PRESETS.cobalt,
  'base64-encoder-decoder': PRESETS.lagoon,
  'url-encoder-decoder': PRESETS.indigo,
  'uuid-random-generator': PRESETS.sunset,
  'timestamp-converter': PRESETS.gold,
  'image-base64-converter': PRESETS.orchid,

  // 8. Essential UtilityTools-inspired additions (6)
  'unit-converter': PRESETS.ocean,
  'bmi-calculator': PRESETS.emerald,
  'hash-generator': PRESETS.ruby,
  'jwt-decoder': PRESETS.amber,
  'markdown-previewer': PRESETS.indigo,
  'color-converter-palette': PRESETS.berry,

  // 9. Round-2 UtilityTools-inspired additions (6)
  'number-to-vietnamese-words': PRESETS.gold,
  'compound-interest-calculator': PRESETS.lime,
  'pomodoro-timer': PRESETS.sunset,
  'regex-tester': PRESETS.violet,
  'utm-builder': PRESETS.ocean,
  'meta-tag-generator': PRESETS.flamingo,

  // 10. Round-3 UtilityTools/all-tools completion (10)
  'pdf-to-text': PRESETS.cobalt,
  'markdown-to-pdf': PRESETS.sunset,
  'image-filters-editor': PRESETS.candy,
  'slug-generator': PRESETS.mintSky,
  'number-base-converter': PRESETS.indigo,
  'code-minifier': PRESETS.emerald,
  'cron-parser': PRESETS.amber,
  'password-strength-checker': PRESETS.ruby,
  'robots-txt-generator': PRESETS.lagoon,
  'sitemap-xml-generator': PRESETS.orchid,
};

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function getCategoryTheme(categorySlug?: string | null): GradientTheme {
  if (!categorySlug) return PRESETS.aurora;
  return CATEGORY_THEMES[categorySlug] || PRESET_LIST[hashString(categorySlug) % PRESET_LIST.length];
}

export function getToolTheme(toolSlug?: string | null, categorySlug?: string | null): GradientTheme {
  if (toolSlug && TOOL_THEMES[toolSlug]) return TOOL_THEMES[toolSlug];
  if (categorySlug && CATEGORY_THEMES[categorySlug]) return CATEGORY_THEMES[categorySlug];
  if (toolSlug) return PRESET_LIST[hashString(toolSlug) % PRESET_LIST.length];
  return PRESETS.aurora;
}
