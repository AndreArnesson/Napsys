import { ReactNode, useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Button } from '@/components/ui/button';
import { ChevronRight, Menu, Search } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useWorkspaceNavigation } from './useWorkspaceNavigation';

interface MainLayoutProps {
  children: ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { copy, groups } = useWorkspaceNavigation();
  const mainRef = useRef<HTMLElement>(null);
  const items = groups.flatMap((group) => group.items);
  const section = items.find((item) => item.href !== '/' && (location.pathname === item.href || location.pathname.startsWith(`${item.href}/`)));
  const companyId = location.pathname.match(/^\/company\/([^/]+)/)?.[1];
  const isAnalysis = !!companyId && location.pathname.includes('/analysis/');

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const key = `scroll-${location.key}`;
    const saved = sessionStorage.getItem(key);
    el.scrollTop = saved ? parseInt(saved, 10) : 0;
    return () => { sessionStorage.setItem(key, el.scrollTop.toString()); };
  }, [location.key]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuickOpen((current) => !current);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => { setOpen(false); setQuickOpen(false); }, [location.pathname]);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a href="#main-content" className="skip-link">{copy.skipToContent}</a>
      {!isMobile && <aside className="hidden w-[236px] shrink-0 md:flex xl:w-[252px]"><Sidebar /></aside>}

      {isMobile && <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[min(85vw,288px)] border-sidebar-border bg-sidebar p-0 [&>button]:text-sidebar-foreground">
          <SheetTitle className="sr-only">{copy.navigation}</SheetTitle>
          <SheetDescription className="sr-only">{copy.subtitle}</SheetDescription>
          <Sidebar onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b bg-card px-4 sm:px-6 lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            {isMobile && <Button variant="ghost" size="icon" aria-label={copy.openMenu} onClick={() => setOpen(true)}><Menu aria-hidden="true" /></Button>}
            <nav aria-label={copy.workspace} className="flex min-w-0 items-center gap-2 text-sm">
              <Link to="/" className="shrink-0 rounded text-muted-foreground transition-colors hover:text-foreground">{copy.workspace}</Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
              {isAnalysis ? <>
                <Link to={`/company/${companyId}`} className="truncate text-muted-foreground hover:text-foreground">{copy.company}</Link>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                <span aria-current="page" className="truncate font-medium">{copy.analysis}</span>
              </> : <span aria-current="page" className="truncate font-medium">{companyId ? copy.company : section?.label || copy.overview}</span>}
            </nav>
          </div>
          <button type="button" onClick={() => setQuickOpen(true)} aria-label={copy.quickNavigation}
            className="flex h-9 shrink-0 items-center gap-2.5 rounded-lg border border-transparent px-2 text-sm text-muted-foreground transition-colors hover:border-border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden lg:inline">{copy.quickNavigation}</span>
            <kbd className="hidden rounded border bg-background px-1.5 py-0.5 font-sans text-[11px] sm:inline">Ctrl K</kbd>
          </button>
        </header>

        <main id="main-content" ref={mainRef} tabIndex={-1} className="scrollbar-thin flex-1 overflow-y-auto outline-none">
          <div className="app-content mx-auto w-full max-w-[1600px] px-4 py-7 sm:px-6 sm:py-8 lg:px-9 lg:py-10">
            {children}
          </div>
        </main>
      </div>

      <Dialog open={quickOpen} onOpenChange={setQuickOpen}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">{copy.quickNavigation}</DialogTitle>
          <DialogDescription className="sr-only">{copy.navigationHint}</DialogDescription>
          <Command label={copy.quickNavigation} className="rounded-xl">
            <CommandInput placeholder={copy.searchPlaceholder} aria-label={copy.quickNavigation} />
            <CommandList label={copy.navigation} className="max-h-[min(65dvh,420px)] p-2">
              <CommandEmpty>{copy.noResults}</CommandEmpty>
              {groups.map((group) => <CommandGroup key={group.label} heading={group.label}>
                {group.items.map(({ href, label, icon: Icon }) => <CommandItem key={href} value={label} className="gap-3 rounded-lg px-3 py-3" onSelect={() => { setQuickOpen(false); navigate(href); }}>
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />{label}
                </CommandItem>)}
              </CommandGroup>)}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </div>
  );
}
