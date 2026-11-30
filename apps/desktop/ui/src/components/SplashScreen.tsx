import { strings } from '../strings';

export interface SplashScreenProps {
  /** Theme guess before settings load (prefers-color-scheme). */
  dark: boolean;
}

/**
 * BL-065: full-window splash shown while settings/theme resolve. index.html
 * paints the same markup statically so the logo is visible before the JS
 * bundle finishes loading; React replaces it on mount.
 */
export function SplashScreen({ dark }: SplashScreenProps) {
  return (
    <div
      role="status"
      aria-label={strings.appName}
      className={`flex h-screen w-screen flex-col items-center justify-center gap-4 ${
        dark ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <img src="/icon.png" alt="" width={112} height={112} className="rounded-2xl shadow-lg" />
      <p className="text-2xl font-semibold">{strings.appName}</p>
      <p className={`text-sm ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{strings.loading}</p>
    </div>
  );
}
