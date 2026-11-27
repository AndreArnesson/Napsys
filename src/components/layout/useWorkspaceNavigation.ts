import { BarChart3, BriefcaseBusiness, LayoutDashboard, Lightbulb, Newspaper, Settings2, Users } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { navigationTranslations } from '@/i18n/navigation';
import { newsTranslations } from '@/i18n/news';

export function useWorkspaceNavigation() {
  const { t, language } = useLanguage();
  const copy = navigationTranslations[language];
  return {
    copy,
    groups: [
      { label: copy.workspace, items: [
        { href: '/', label: t.nav.dashboard, icon: LayoutDashboard },
        { href: '/portfolio', label: t.portfolio.title, icon: BriefcaseBusiness },
      ] },
      { label: copy.research, items: [
        { href: '/compare', label: copy.compare, icon: BarChart3 },
        { href: '/companions', label: t.companions.title, icon: Users },
        { href: '/news', label: newsTranslations[language].title, icon: Newspaper },
      ] },
      { label: copy.manage, items: [
        { href: '/improvements', label: t.improvements.title, icon: Lightbulb },
        { href: '/settings', label: t.nav.settings, icon: Settings2 },
      ] },
    ],
  };
}
