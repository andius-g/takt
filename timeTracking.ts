export type DayStatus = 'work' | 'vacation' | 'sick' | 'holiday' | 'free';

export type WidgetVisibilityMode = 'go' | 'come' | 'both';
export type KeyboardMode = 'app' | 'system';
export type AppStyleMode = 'classic' | 'asymmetric';
export type AppIconTheme = 'blue' | 'rose';
export type MainScreen = 'start' | 'clock' | 'week' | 'menu' | 'watch';

export interface TimeParts {
  h: string; // '00'..'23'
  m: string; // '00'..'59'
  s: string; // '00'..'59'
}

export interface SessionBlock {
  start: TimeParts | null;
  end: TimeParts | null;
}

export interface DayRecord {
  status: DayStatus;
  sessions: SessionBlock[];
  smokeCount: number;
  smokeTotalMins: number;
  dayFinalized: boolean;
  // Legacy compatibility fields for v2.1.7 JSON backup import/export
  startH?: string;
  startM?: string;
  endH?: string;
  endM?: string;
}

export interface AppSettings {
  userName: string;
  phrasesEnabled: boolean;
  phraseGreetingSelected: string;
  phraseFarewellSelected: string;
  phraseGreetingCustom: string;
  phraseFarewellCustom: string;
  sollHours: number;
  sollMinutes: number;
  weeklyHours: number;
  glzBaseHours: number;
  glzBaseDate: string; // YYYY-MM-DD or ''
  pauseNotifyEnabled: boolean;
  pauseNotifyLeadMins: number;
  sollWidgetEnabled: boolean;
  sollWidgetMode: WidgetVisibilityMode;
  pauseWatcherEnabled: boolean;
  pauseWatcherMode: WidgetVisibilityMode;
  keyboardMode: KeyboardMode;
  isSmoker: boolean;
  smokeMinutesPerBreak: number;
  appStyleMode: AppStyleMode;
  appAsymIntensity: number; // 0..100
  appHue: number; // 0..360
  appLightness: number; // 28..66
  selectedScribbles: string[]; // max 5
  scribbleSizePct: number; // 15..100
  appIconTheme: AppIconTheme;
}

export const DEFAULT_SETTINGS: AppSettings = {
  userName: '',
  phrasesEnabled: true,
  phraseGreetingSelected: '',
  phraseFarewellSelected: '',
  phraseGreetingCustom: '',
  phraseFarewellCustom: '',
  sollHours: 8,
  sollMinutes: 0,
  weeklyHours: 40,
  glzBaseHours: 0,
  glzBaseDate: '',
  pauseNotifyEnabled: false,
  pauseNotifyLeadMins: 10,
  sollWidgetEnabled: true,
  sollWidgetMode: 'both',
  pauseWatcherEnabled: true,
  pauseWatcherMode: 'both',
  keyboardMode: 'app',
  isSmoker: false,
  smokeMinutesPerBreak: 5,
  appStyleMode: 'classic',
  appAsymIntensity: 55,
  appHue: 195,
  appLightness: 44,
  selectedScribbles: ['rocket', 'crescent', 'comet', 'planet', 'sun'],
  scribbleSizePct: 50,
  appIconTheme: 'blue',
};

export interface DayBreakdown {
  presSecs: number;
  gapSecs: number;
  smokeSecs: number;
  legalPauseMinSecs: number;
  remLegalSecs: number;
  deductSecs: number;
  netSecs: number;
  isLive: boolean;
}

export type AmpelLevel = 'gruen' | 'gelb' | 'rot';

export interface GlzAmpelResult {
  totalHours: number;
  level: AmpelLevel;
  infoText: string;
  formattedPill: string;
}

export interface StampStatusInfo {
  state: 'neutral' | 'in' | 'out' | 'final';
  cardLabel: string;
  cardDetail: string;
}

export interface PauseWatcherInfo {
  visible: boolean;
  stage: '30m' | '45m';
  isPeek45: boolean;
  badgeText: string;
  limitClockStr: string;
  remainingSecs: number;
  progressRatio: number; // 0..1 for watch progress ring
}

export interface KeypadRequest {
  mode: 'hhmm' | 'number';
  label: string;
  initialValue: string;
  min?: number;
  max?: number;
  step?: number;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  onChange: (value: string, finalized: boolean) => void;
  onEnter?: () => void;
}
