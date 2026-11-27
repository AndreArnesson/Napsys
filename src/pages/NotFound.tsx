import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { BrandMark } from '@/components/layout/BrandMark';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/i18n/LanguageContext';
import { workspaceExperience } from '@/i18n/workspaceExperience';

const NotFound = () => {
  const location = useLocation();
  const { language } = useLanguage();
  const copy = workspaceExperience[language];

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-6 py-12">
      <div className="max-w-md text-center">
        <BrandMark className="mx-auto mb-10 h-12 w-12" />
        <p className="mb-4 text-sm font-medium tracking-[0.2em] text-primary">404</p>
        <h1 className="text-3xl font-semibold tracking-tight">{copy.notFound}</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">{copy.notFoundDescription}</p>
        <Button asChild className="mt-8"><Link to="/">{copy.returnHome}</Link></Button>
      </div>
    </div>
  );
};

export default NotFound;
