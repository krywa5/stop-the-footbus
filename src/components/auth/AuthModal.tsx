import type React from 'react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Chrome, Loader2, LogIn, MailCheck, UserPlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '@/services/authService';
import { AUTH_PROFILE_QUERY_KEY } from '@/hooks/useAuthProfile';
import { registerInput } from '@/lib/utils';
import { showToast } from '@/store/useToastStore';

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Podaj adres e-mail' })
    .trim()
    .email('Podaj poprawny adres e-mail'),
  password: z
    .string({ required_error: 'Podaj hasło' })
    .min(6, 'Hasło musi mieć minimum 6 znaków'),
});

const registerSchema = z.object({
  email: z
    .string({ required_error: 'Podaj adres e-mail' })
    .trim()
    .email('Podaj poprawny adres e-mail'),
  password: z
    .string({ required_error: 'Podaj hasło' })
    .min(6, 'Hasło musi mieć minimum 6 znaków'),
  firstName: z
    .string({ required_error: 'Podaj swoje imię' })
    .trim()
    .min(2, 'Imię musi mieć min. 2 znaki')
    .max(30, 'Maksymalnie 30 znaków'),
  nick: z
    .string()
    .trim()
    .max(24, 'Maksymalnie 24 znaki')
    .optional()
    .or(z.literal('')),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onOpenChange }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<
    string | null
  >(null);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPendingConfirmationEmail(null);
    }
    onOpenChange(nextOpen);
  };

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '', firstName: '', nick: '' },
  });

  const handleLoginSubmit = async (values: LoginFormValues) => {
    setIsLoading(true);
    try {
      await signInWithEmail(values);
      await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
      showToast('Zalogowano pomyślnie!', undefined, 'success');
      onOpenChange(false);
    } catch (err) {
      showToast(
        'Błąd logowania',
        err instanceof Error ? err.message : 'Spróbuj ponownie.',
        'destructive',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterSubmit = async (values: RegisterFormValues) => {
    setIsLoading(true);
    try {
      const result = await registerWithEmail({
        email: values.email,
        password: values.password,
        firstName: values.firstName,
        nick: values.nick || undefined,
      });

      if (result.requiresEmailConfirmation) {
        setPendingConfirmationEmail(values.email.trim());
        registerForm.reset();
        showToast(
          t('auth.confirmEmailTitle'),
          `Sprawdź skrzynkę ${values.email.trim()} i kliknij link aktywacyjny.`,
          'success',
        );
        return;
      }

      await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
      showToast('Konto utworzone! Powodzenia na boisku!', undefined, 'success');
      handleDialogOpenChange(false);
    } catch (err) {
      showToast(
        'Błąd rejestracji',
        err instanceof Error ? err.message : 'Spróbuj ponownie.',
        'destructive',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      const profile = await signInWithGoogle();
      if (profile) {
        await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
        showToast('Zalogowano przez Google!', undefined, 'success');
        onOpenChange(false);
      }
    } catch (err) {
      showToast(
        'Błąd logowania Google',
        err instanceof Error ? err.message : 'Spróbuj ponownie.',
        'destructive',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="sm:max-w-md">
        {pendingConfirmationEmail ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-400 shadow-lg">
              <MailCheck className="h-7 w-7" />
            </div>

            <DialogHeader className="text-center space-y-2">
              <DialogTitle className="text-center text-xl">
                {t('auth.confirmEmailTitle')}
              </DialogTitle>
              <DialogDescription className="text-center leading-relaxed text-foreground/85">
                {t('auth.confirmEmailBody', {
                  email: pendingConfirmationEmail,
                })}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-3.5 py-2.5 text-xs font-mono font-semibold text-emerald-200 break-all">
              {pendingConfirmationEmail}
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  loginForm.setValue('email', pendingConfirmationEmail);
                  setPendingConfirmationEmail(null);
                  setActiveTab('login');
                }}
              >
                {t('auth.confirmEmailGoToLogin')}
              </Button>
              <Button
                type="button"
                className="w-full"
                onClick={() => handleDialogOpenChange(false)}
              >
                {t('auth.confirmEmailDone')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('auth.modalTitle')}</DialogTitle>
              <DialogDescription>
                {t('game.loginToSavePrompt')}
              </DialogDescription>
            </DialogHeader>

            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full font-semibold"
              disabled={isLoading}
              onClick={handleGoogleLogin}
            >
              <Chrome className="h-4 w-4 text-emerald-400" />
              {t('auth.googleBtn')}
            </Button>

            <div className="relative flex items-center justify-center py-1">
              <Separator />
              <span className="absolute bg-card px-2.5 text-xs uppercase text-muted-foreground">
                {t('auth.orEmail')}
              </span>
            </div>

            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'login' | 'register')}
              className="w-full"
            >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="login">{t('auth.loginTab')}</TabsTrigger>
            <TabsTrigger value="register">{t('auth.registerTab')}</TabsTrigger>
          </TabsList>

          <TabsContent value="login">
            <form
              onSubmit={loginForm.handleSubmit(handleLoginSubmit)}
              className="space-y-3.5 pt-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="login-email">{t('auth.emailLabel')}</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="zawodnik@klub.pl"
                  {...registerInput(loginForm.register('email'))}
                />
                {loginForm.formState.errors.email && (
                  <p className="text-xs text-red-400">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">{t('auth.passwordLabel')}</Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...registerInput(loginForm.register('password'))}
                />
                {loginForm.formState.errors.password && (
                  <p className="text-xs text-red-400">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {t('auth.loginSubmit')}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="register">
            <form
              onSubmit={registerForm.handleSubmit(handleRegisterSubmit)}
              className="space-y-3.5 pt-2"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-firstname">{t('auth.firstNameLabel')}</Label>
                  <Input
                    id="reg-firstname"
                    placeholder="np. Robert"
                    {...registerInput(registerForm.register('firstName'))}
                  />
                  {registerForm.formState.errors.firstName && (
                    <p className="text-xs text-red-400">
                      {registerForm.formState.errors.firstName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-nick">Nick (opcjonalnie)</Label>
                  <Input
                    id="reg-nick"
                    placeholder="np. Lewy9"
                    {...registerInput(registerForm.register('nick'))}
                  />
                  {registerForm.formState.errors.nick && (
                    <p className="text-xs text-red-400">
                      {registerForm.formState.errors.nick.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-email">{t('auth.emailLabel')}</Label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="zawodnik@klub.pl"
                  {...registerInput(registerForm.register('email'))}
                />
                {registerForm.formState.errors.email && (
                  <p className="text-xs text-red-400">
                    {registerForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-password">{t('auth.passwordLabel')}</Label>
                <Input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  {...registerInput(registerForm.register('password'))}
                />
                {registerForm.formState.errors.password && (
                  <p className="text-xs text-red-400">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                {t('auth.registerSubmit')}
              </Button>
            </form>
          </TabsContent>
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
