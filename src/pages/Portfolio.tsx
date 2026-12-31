import { HistoricalPortfolio } from '@/components/portfolio/HistoricalPortfolio';
import { ValueHistory } from '@/components/economy/EconomySnapshotHistory';
import { workspaceExperience } from '@/i18n/workspaceExperience';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, Briefcase, ChevronRight, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Navigate, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MontrosePanel } from '@/components/portfolio/MontrosePanel';
import { PortfolioOverview } from '@/components/portfolio/PortfolioOverview';
import { EconomyOverview } from '@/components/economy/EconomyOverview';

export default function Portfolio() {
  const { user, loading: authLoading } = useAuth();
  const { t, language } = useLanguage();
  const copy = workspaceExperience[language];
  const [params, setParams] = useSearchParams();
  const requested = params.get('view');
  const view = requested === 'accounts' || requested === 'history' || requested === 'manual' ? requested : 'portfolios';
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const sv = language === 'sv';

  const { data: portfolios, isLoading } = useQuery({
    queryKey: ['portfolios'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('portfolios')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user && view === 'manual',
  });

  const createPortfolio = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from('portfolios').insert({ name, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolios'] });
      setShowCreate(false);
      setNewName('');
    },
    onError: () => toast.error(t.common.error),
  });

  const deletePortfolio = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('portfolios').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolios'] });
    },
    onError: () => toast.error(t.common.error),
  });

  if (authLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  if (requested === 'holdings') return (
    <MainLayout>
      <div className="space-y-5">
        <Link className="text-sm text-primary" to="?view=history">← {sv ? 'Historik' : 'History'}</Link>
        <h1 className="text-2xl font-semibold">{sv ? 'Historiska innehav' : 'Historical holdings'}</h1>
        <HistoricalPortfolio userId={user.id} key={user.id} />
      </div>
    </MainLayout>
  );

  if (requested === 'distribution') return (
    <MainLayout>
      <div className="space-y-5">
        <Link className="text-sm text-primary" to="/portfolio">← {t.portfolio.title}</Link>
        <h1 className="text-2xl font-semibold">{sv ? 'Portföljfördelning' : 'Portfolio allocation'}</h1>
        <MontrosePanel key={user.id} userId={user.id} />
      </div>
    </MainLayout>
  );

  return (
    <MainLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t.portfolio.title}</h1>
        <Tabs value={view} onValueChange={value => setParams(value === 'portfolios' ? {} : { view: value })}>
          <TabsList className="mb-4">
            <TabsTrigger value="portfolios">Montrose</TabsTrigger>
            <TabsTrigger value="accounts">{sv ? 'Övriga konton' : 'Other accounts'}</TabsTrigger>
            <TabsTrigger value="history">{sv ? 'Historik' : 'History'}</TabsTrigger>
          </TabsList>
          <TabsContent value="portfolios">
            <MontrosePanel compact key={user.id} userId={user.id} />
          </TabsContent>
          <TabsContent value="accounts" className="space-y-5">
            <EconomyOverview accountsOnly />
            <Link className="inline-flex items-center gap-2 text-sm text-primary" to="?view=manual">
              <Briefcase className="h-4 w-4" />{sv ? 'Manuella portföljer' : 'Manual portfolios'}
            </Link>
          </TabsContent>
          <TabsContent value="history" className="space-y-5">
            <Link className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline" to="?view=holdings">
              {sv ? 'Visa historiska innehav' : 'View historical holdings'} <ChevronRight className="h-4 w-4" />
            </Link>
            <ValueHistory />
          </TabsContent>
          <TabsContent value="manual">
            <div className="space-y-6">
              <Link className="text-sm font-medium text-primary" to="?view=holdings">{sv ? 'Visa historiska innehav' : 'View historical holdings'} →</Link>
              {portfolios && portfolios.length > 0 && <details>
                <summary className="cursor-pointer text-sm">{sv ? 'Visa diagram' : 'Show charts'}</summary>
                <PortfolioOverview portfolios={portfolios.map(p => ({ id: p.id, name: p.name }))} />
              </details>}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-xl font-bold">{sv ? 'Portföljer' : 'Portfolios'}</h2>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => navigate('/portfolio/update')}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    {sv ? 'Uppdatera portföljer' : 'Update portfolios'}
                  </Button>
                  <Button onClick={() => setShowCreate(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    {t.portfolio.createPortfolio}
                  </Button>
                </div>
              </div>

              {isLoading ? (
                <p className="text-muted-foreground">{t.common.loading}</p>
              ) : !portfolios?.length ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Briefcase className="h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-lg font-medium">{t.portfolio.noPortfolios}</p>
                    <p className="text-muted-foreground mb-4">{t.portfolio.noPortfoliosDescription}</p>
                    <Button onClick={() => setShowCreate(true)}>
                      <Plus className="h-4 w-4 mr-2" />
                      {t.portfolio.createPortfolio}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {portfolios.map((p) => (
                    <Card key={p.id} className="group relative transition-colors hover:border-primary/40">
                      <Link to={`/portfolio/${p.id}`} className="block rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Briefcase className="h-5 w-5" /></span>
                        <h3 className="pr-8 text-lg font-semibold tracking-tight group-hover:text-primary">{p.name}</h3>
                        <p className="mt-2 text-sm text-muted-foreground">{copy.created} {new Date(p.created_at).toLocaleDateString(language === 'sv' ? 'sv-SE' : 'en-GB')}</p>
                        <span className="mt-5 flex items-center justify-between border-t pt-4 text-sm font-medium text-primary">{copy.openPortfolio}<ChevronRight className="h-4 w-4" /></span>
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-4 top-4 h-9 w-9 text-muted-foreground hover:text-destructive"
                        aria-label={`${t.common.delete} ${p.name}`}
                        onClick={() => {
                          if (confirm(t.common.confirm + '?')) deletePortfolio.mutate(p.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </Card>
                  ))}
                </div>
              )}

              <Dialog open={showCreate} onOpenChange={setShowCreate}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t.portfolio.createPortfolio}</DialogTitle>
                  </DialogHeader>
                  <Label htmlFor="portfolio-name">{copy.portfolioName}</Label>
                  <Input
                    id="portfolio-name"
                    autoFocus
                    placeholder={t.portfolio.portfolioName}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && newName.trim() && !createPortfolio.isPending && createPortfolio.mutate(newName.trim())}
                  />
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setShowCreate(false)}>{t.common.cancel}</Button>
                    <Button onClick={() => newName.trim() && createPortfolio.mutate(newName.trim())} disabled={!newName.trim() || createPortfolio.isPending}>
                      {createPortfolio.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                      {t.common.save}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
