import Icon from './Icon.jsx';
import { useTheme } from '../theme/useTheme.js';

const NEXT = { system: 'light', light: 'dark', dark: 'system' };
const LABEL = { system: 'Tema automatico', light: 'Tema chiaro', dark: 'Tema scuro' };
const ICON = { system: 'auto', light: 'sun', dark: 'moon' };

export default function ThemeToggle({ className = 'icon-btn' }) {
  const { pref, choose } = useTheme();
  return (
    <button
      className={className}
      onClick={() => choose(NEXT[pref])}
      aria-label={`${LABEL[pref]}: tocca per cambiare`}
      title={LABEL[pref]}
    >
      <Icon name={ICON[pref]} />
    </button>
  );
}
