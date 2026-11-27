import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BookOpen, Layers3, BriefcaseBusiness, Loader2 } from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';
import { workspaceExperience } from '@/i18n/workspaceExperience';
import { toast } from 'sonner';
import { z } from 'zod';

const authSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export default function Auth() {
  const navigate = useNavigate();
  const { user, signIn, signUp, signInWithGoogle, loading: authLoading } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const copy = workspaceExperience[language];
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('login');

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const result = authSchema.safeParse({ email, password });
    if (!result.success) {
      toast.error(result.error.errors[0].path[0] === 'email' ? copy.invalidEmail : copy.shortPassword);
      return;
    }

    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);

    if (error) {
      toast.error(error.message);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error(copy.passwordsDiffer);
      return;
    }

    const result = authSchema.safeParse({ email, password });
    if (!result.success) {
      toast.error(result.error.errors[0].path[0] === 'email' ? copy.invalidEmail : copy.shortPassword);
      return;
    }

    setLoading(true);
    const { error } = await signUp(email, password);
    setLoading(false);

    if (error) {
      if (error.message.includes('already registered')) {
        toast.error(copy.alreadyRegistered);
      } else {
        toast.error(error.message);
      }
    } else {
      toast.success(copy.verifyEmail);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    const { error } = await signInWithGoogle();
    setLoading(false);

    if (error) {
      toast.error(error.message);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh bg-card lg:grid-cols-2">
      <section className="hidden flex-col bg-[#102e2b] px-12 py-10 text-white lg:flex xl:px-20">
        <div className="flex items-center gap-3">
          <BrandMark className="bg-[#a3e7c2] text-[#102e2b]" />
          <span className="text-2xl font-semibold tracking-tight">Napsys<span className="text-[#a3e7c2]">.</span></span>
        </div>
        <div className="my-auto max-w-xl py-12">
          <p className="mb-6 text-xs font-medium uppercase tracking-[0.18em] text-[#a3e7c2]">{copy.authEyebrow}</p>
          <p className="whitespace-pre-line text-5xl font-medium leading-[1.12] tracking-[-0.04em] xl:text-6xl">{copy.authTitle}</p>
          <p className="mt-6 max-w-md text-base leading-relaxed text-white/65">{copy.authDescription}</p>
          <div aria-hidden="true" className="my-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] px-6 pb-4 pt-5">
            <div className="mb-4 flex items-center justify-between"><span className="text-xs tracking-wide text-white/50">{copy.authTagline}</span><Layers3 className="h-4 w-4 text-[#a3e7c2]" /></div>
            <svg viewBox="0 0 440 115" className="w-full" fill="none">
              <path d="M0 24H440M0 58H440M0 92H440" stroke="white" strokeOpacity=".07" />
              <path d="M0 96 35 89 72 95 109 72 145 78 182 51 218 61 255 38 291 47 327 23 364 31 402 13 440 5" stroke="#a3e7c2" strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M0 96 45 94 90 86 135 83 180 70 225 73 270 60 315 57 360 46 405 43 440 36" stroke="white" strokeOpacity=".3" strokeWidth="1.5" strokeDasharray="4 5" />
            </svg>
          </div>
          <div className="space-y-5">
            {[
              { Icon: BookOpen, title: copy.authFeature1, description: copy.authFeature1Description },
              { Icon: Layers3, title: copy.authFeature2, description: copy.authFeature2Description },
              { Icon: BriefcaseBusiness, title: copy.authFeature3, description: copy.authFeature3Description },
            ].map(({ Icon, title, description }) => <div key={title} className="flex items-start gap-4">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-[#a3e7c2]"><Icon className="h-4 w-4" /></div>
              <div><p className="text-sm font-medium">{title}</p><p className="mt-1 text-sm leading-relaxed text-white/50">{description}</p></div>
            </div>)}
          </div>
        </div>
        <p className="text-xs text-white/40">{copy.authFooter}</p>
      </section>
      <section className="flex min-h-dvh flex-col px-6 py-7 sm:px-12">
        <div className="flex items-center justify-between gap-4 lg:justify-end">
          <div className="flex items-center gap-2 lg:hidden"><BrandMark /><span className="text-xl font-semibold tracking-tight">Napsys.</span></div>
          <div className="flex rounded-lg border p-1" aria-label={t.settings.language}>
            {(['sv', 'en'] as const).map(value => <button key={value} type="button" onClick={() => setLanguage(value)} aria-pressed={language === value} className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${language === value ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{value.toUpperCase()}</button>)}
          </div>
        </div>
        <div className="mx-auto my-auto w-full max-w-sm space-y-7 py-12">
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copy.authTagline}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{activeTab === 'login' ? copy.authWelcome : copy.authCreate}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{activeTab === 'login' ? copy.authWelcomeDescription : copy.authCreateDescription}</p>
        </div>
        <Card className="border-0 shadow-none">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <CardHeader className="px-0 pt-0">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">{t.auth.login}</TabsTrigger>
                <TabsTrigger value="signup">{t.auth.signup}</TabsTrigger>
              </TabsList>
            </CardHeader>

            <CardContent className="space-y-5 px-0 pb-0">
              {/* Google OAuth */}
              <Button
                variant="outline"
                className="h-11 w-full gap-2"
                onClick={handleGoogleLogin}
                disabled={loading}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {t.auth.signInWithGoogle}
              </Button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">
                    {t.auth.orContinueWith}
                  </span>
                </div>
              </div>

              {/* Login Tab */}
              <TabsContent value="login" className="space-y-4 mt-0">
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">{t.auth.email}</Label>
                    <Input
                      id="login-email"
                      type="email" autoComplete="email" className="h-11"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">{t.auth.password}</Label>
                    <Input
                      id="login-password"
                      autoComplete="current-password"
                      type="password" className="h-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="h-11 w-full" disabled={loading}>
                    {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t.auth.login}
                  </Button>
                </form>
              </TabsContent>

              {/* Signup Tab */}
              <TabsContent value="signup" className="space-y-4 mt-0">
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">{t.auth.email}</Label>
                    <Input
                      id="signup-email"
                      type="email" autoComplete="email" className="h-11"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">{t.auth.password}</Label>
                    <Input
                      id="signup-password"
                      autoComplete="new-password"
                      placeholder={copy.passwordHint}
                      type="password" className="h-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm-password">{t.auth.confirmPassword}</Label>
                    <Input
                      id="confirm-password"
                      autoComplete="new-password"
                      type="password" className="h-11"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="h-11 w-full" disabled={loading}>
                    {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t.auth.signup}
                  </Button>
                </form>
              </TabsContent>
            </CardContent>
          </Tabs>
        </Card>
      </div>
        <p className="text-center text-xs text-muted-foreground">Napsys · {copy.authFooter}</p>
      </section>
    </div>
  );
}
