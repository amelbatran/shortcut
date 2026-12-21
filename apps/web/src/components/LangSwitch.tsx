import { LOCALE_NAMES } from '@shortcut/core';
import { getLocale } from '@/lib/i18n';
import { setLocaleAction } from '@/app/locale-action';

/** Switches between Arabic and English. Shows the other language's own name. */
export async function LangSwitch({ className = 'btn btn-ghost btn-sm' }: { className?: string }) {
  const other = (await getLocale()) === 'ar' ? 'en' : 'ar';
  return (
    <form action={setLocaleAction}>
      <input type="hidden" name="locale" value={other} />
      <button className={className} type="submit" lang={other} data-testid="lang-switch">{LOCALE_NAMES[other]}</button>
    </form>
  );
}
