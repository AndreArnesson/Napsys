import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/i18n/LanguageContext';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChevronDown, Download, Globe2, Loader2, LogOut, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { runBackup } from '@/lib/backup';
import { BrandMark } from './BrandMark';
import { useWorkspaceNavigation } from './useWorkspaceNavigation';

interface SidebarProps {
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const location = useLocation();
  const { t, language, setLanguage } = useLanguage();
  const { signOut, user } = useAuth();
  const { resolvedTheme, theme, setTheme } = useTheme();
  const { copy, groups } = useWorkspaceNavigation();
  const [backingUp, setBackingUp] = useState(false);
  const isDark = (resolvedTheme ?? theme) === 'dark';

  const handleBackup = async () => {
    if (backingUp) return;
    setBackingUp(true);
    try {
      await runBackup();
      toast.success(t.settings.backupExported);
    } catch {
      toast.error(t.settings.backupFailed);
    } finally {
      setBackingUp(false);
    }
  };

  const isActive = (href: string) => href === '/'
    ? location.pathname === '/' || location.pathname.startsWith('/company/')
    : location.pathname === href || location.pathname.startsWith(`${href}/`);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-6 pb-7 pt-7">
        <Link to="/" onClick={onNavigate} className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring" aria-label="Napsys">
          <BrandMark className="bg-sidebar-primary text-sidebar-primary-foreground" />
          <span className="text-[23px] font-semibold tracking-[-0.045em] text-white">napsys<span className="text-sidebar-primary">.</span></span>
        </Link>
      </div>

      <nav aria-label={copy.navigation} className="scrollbar-thin flex-1 space-y-7 overflow-y-auto px-3 pb-5">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-sidebar-foreground/65">{group.label}</p>
            <div className="space-y-1">
              {group.items.map(({ href, label, icon: Icon }) => (
                <Link key={href} to={href} onClick={onNavigate} aria-current={isActive(href) ? 'page' : undefined}
                  className={cn('flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                    isActive(href) ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white')}>
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.65} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-4 border-t border-sidebar-border px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="group" aria-label={t.settings.language}>
            <Globe2 className="mr-1 h-4 w-4 text-sidebar-foreground/70" aria-hidden="true" />
            {(['sv', 'en'] as const).map((lang) => (
              <button key={lang} type="button" onClick={() => setLanguage(lang)} aria-pressed={language === lang}
                className={cn('min-h-8 rounded-md px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                  language === lang ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground hover:bg-sidebar-accent/60')}>
                {lang.toUpperCase()}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            aria-label={isDark ? copy.lightTheme : copy.darkTheme} title={isDark ? copy.lightTheme : copy.darkTheme} onClick={() => setTheme(isDark ? 'light' : 'dark')}>
            {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring" aria-label={copy.account}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sidebar-border bg-sidebar-accent text-sm font-semibold text-sidebar-accent-foreground">
                {user?.email?.slice(0, 2).toUpperCase() || 'N'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-white">{copy.personalWorkspace}</span>
                {user?.email && <span className="block truncate text-xs text-sidebar-foreground/75">{user.email}</span>}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-60">
            <DropdownMenuLabel className="truncate">{user?.email || copy.personalWorkspace}</DropdownMenuLabel>
            {user && <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleBackup()} disabled={backingUp} className="gap-2">
                {backingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{t.settings.backup}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void signOut()} className="gap-2"><LogOut className="h-4 w-4" />{t.nav.logout}</DropdownMenuItem>
            </>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
