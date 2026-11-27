import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { workspaceExperience } from '@/i18n/workspaceExperience';
import { useTheme } from 'next-themes';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Save, Download } from 'lucide-react';
import { toast } from 'sonner';
import { runBackup, getLastBackupAt } from '@/lib/backup';

const currencies = ['SEK', 'EUR', 'USD', 'GBP', 'NOK', 'DKK'];

export default function Settings() {
  const { user } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const copy = workspaceExperience[language];
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('SEK');
  const [lastBackup, setLastBackup] = useState(getLastBackupAt());

  // Fetch profile
  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user!.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setDefaultCurrency(profile.default_currency || 'SEK');
      if (profile.default_language === 'en' || profile.default_language === 'sv') {
        setLanguage(profile.default_language);
      }
    }
  }, [profile]);

  const updateProfile = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          default_currency: defaultCurrency,
          default_language: language,
        })
        .eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', user?.id] });
      toast.success(t.common.success);
    },
    onError: () => {
      toast.error(t.common.error);
    },
  });

  const exportBackup = useMutation({
    mutationFn: () => runBackup(),
    onSuccess: (backup) => {
      setLastBackup(backup.exported_at);
      toast.success(t.settings.backupExported);
    },
    onError: () => {
      toast.error(t.settings.backupFailed);
    },
  });

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="max-w-4xl space-y-6">
        <PageHeader eyebrow={copy.account} title={t.settings.title} description={copy.settingsDescription} />

        <div className="grid items-start gap-6 md:grid-cols-2">
        {/* Profile Settings */}
        <Card>
          <CardHeader>
            <CardTitle>{t.settings.profile}</CardTitle>
            <CardDescription>
              {copy.profileDescription}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-email">{t.auth.email}</Label>
              <Input id="settings-email" value={user?.email || ''} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-name">{t.settings.displayName}</Label>
              <Input
                id="settings-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={copy.namePlaceholder}
              />
            </div>
          </CardContent>
        </Card>

        {/* Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>{t.settings.preferences}</CardTitle>
            <CardDescription>{copy.preferencesDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-language">{t.settings.language}</Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as 'sv' | 'en')}>
                <SelectTrigger id="settings-language" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sv">Svenska</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="settings-currency">{t.settings.currency}</Label>
              <Select value={defaultCurrency} onValueChange={setDefaultCurrency}>
                <SelectTrigger id="settings-currency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((cur) => (
                    <SelectItem key={cur} value={cur}>
                      {cur}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-theme">{t.settings.theme}</Label>
              <Select value={theme ?? 'system'} onValueChange={setTheme}>
                <SelectTrigger id="settings-theme"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">{t.settings.light}</SelectItem>
                  <SelectItem value="dark">{t.settings.dark}</SelectItem>
                  <SelectItem value="system">{t.settings.system}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
        </div>

        {/* Backup */}
        <Card>
          <CardHeader>
            <CardTitle>{t.settings.backup}</CardTitle>
            <CardDescription>{t.settings.backupDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={() => exportBackup.mutate()}
              disabled={exportBackup.isPending}
              variant="outline" className="gap-2"
            >
              {exportBackup.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {t.settings.exportBackup}
            </Button>
            <div className="text-sm text-muted-foreground">
              {t.settings.lastBackup}:{' '}
              {lastBackup
                ? new Date(lastBackup).toLocaleString(language === 'sv' ? 'sv-SE' : 'en-GB')
                : t.settings.neverBackup}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end border-t pt-5"><Button
          onClick={() => updateProfile.mutate()}
          disabled={updateProfile.isPending}
          className="gap-2"
        >
          {updateProfile.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {t.settings.save}
        </Button></div>
      </div>
    </MainLayout>
  );
}
