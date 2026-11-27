import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { workspaceExperience } from '@/i18n/workspaceExperience';
import { StockCompanionsManager } from '@/components/companions/StockCompanionsManager';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';

export default function StockCompanions() {
  const { user, loading } = useAuth();
  const { t, language } = useLanguage();
  const copy = workspaceExperience[language];
  if (loading) return <MainLayout><div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div></MainLayout>;
  if (!user) return <Navigate to="/auth" replace />;

  return <MainLayout>
    <div className="space-y-6">
      <PageHeader eyebrow={copy.community} title={t.companions.title} description={copy.companionsDescription} />
      <StockCompanionsManager />
    </div>
  </MainLayout>;
}
