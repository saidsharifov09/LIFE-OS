// Тема оформления: тёмная (по умолчанию), светлая или «как в системе»; стиль «Чистый» или «Стекло».
// Хранится в localStorage — это настройка конкретного устройства (iPhone и ноутбук могут отличаться).
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';
/** Стиль: «Чистый» (минимализм, по умолчанию) или «Стекло» (Glassy) */
export type UiStyle = 'clean' | 'glass';

interface ThemeApi {
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  lowBlur: boolean;
  style: UiStyle;
  setStyle: (s: UiStyle) => void;
  setLowBlur: (v: boolean) => void;
  isDark: boolean;
}

const Ctx = createContext<ThemeApi>(null as unknown as ThemeApi);
export const useTheme = () => useContext(Ctx);

function read(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* приватный режим */ }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => read('lifeos.theme', 'dark') as ThemeMode);
  const [lowBlur, setLowBlurState] = useState(() => read('lifeos.lowBlur', '0') === '1');
  const [style, setStyleState] = useState<UiStyle>(() => (read('lifeos.style', 'clean') === 'glass' ? 'glass' : 'clean'));
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = () => setSystemDark(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  const isDark = mode === 'dark' || (mode === 'system' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.toggle('style-clean', style === 'clean');
    const color = style === 'clean' ? (isDark ? '#000000' : '#ebebeb') : (isDark ? '#0b1020' : '#f4efe9');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [isDark, style]);
  useEffect(() => { document.documentElement.classList.toggle('low-blur', lowBlur); }, [lowBlur]);

  return (
    <Ctx.Provider
      value={{
        mode, isDark, lowBlur, style,
        setStyle: (v) => { write('lifeos.style', v); setStyleState(v); },
        setMode: (m) => { write('lifeos.theme', m); setModeState(m); },
        setLowBlur: (v) => { write('lifeos.lowBlur', v ? '1' : '0'); setLowBlurState(v); },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
