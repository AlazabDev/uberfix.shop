import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { detectRegion, normalizePhoneForRegion } from '@/lib/phoneRegion';

interface WhatsAppPhoneVerificationProps {
  onVerified: (phone: string) => void;
}

export function WhatsAppPhoneVerification({ onVerified }: WhatsAppPhoneVerificationProps) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [error, setError] = useState('');
  const region = useMemo(() => detectRegion(), []);
  const normalized = useMemo(() => normalizePhoneForRegion(phone, region), [phone, region]);
  const onVerifiedRef = useRef(onVerified);
  onVerifiedRef.current = onVerified;

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (!active || !user?.phone_confirmed_at || !user.phone) return;
      onVerifiedRef.current(user.phone);
    });
    return () => { active = false; };
  }, []);

  const sendCode = async () => {
    if (!normalized.valid || !normalized.e164) {
      setError(normalized.reason || `أدخل رقمًا صالحًا، مثل ${region.example}`);
      return;
    }
    setBusy('send');
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('send-whatsapp-otp', {
        body: { phone: normalized.e164 },
      });
      if (invokeError) throw invokeError;
      if (!data?.success) throw new Error(data?.error || 'تعذر إرسال رمز التحقق');
      setOtpSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر إرسال رمز التحقق');
    } finally {
      setBusy(null);
    }
  };

  const verifyCode = async () => {
    if (!normalized.e164 || !/^\d{4,8}$/.test(code.trim())) {
      setError('أدخل رمز التحقق المرسل إلى واتساب');
      return;
    }
    setBusy('verify');
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('verify-whatsapp-otp', {
        body: { phone: normalized.e164, code: code.trim() },
      });
      if (invokeError) throw invokeError;
      if (!data?.token_hash) throw new Error(data?.error || 'رمز التحقق غير صحيح أو منتهي');

      const { data: sessionData, error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: data.token_hash,
        type: 'magiclink',
      });
      if (verifyError) throw verifyError;
      const verifiedUser = sessionData.user;
      if (!verifiedUser?.phone_confirmed_at || !verifiedUser.phone) {
        throw new Error('تعذر تأكيد رقم الهاتف لهذه الجلسة');
      }
      onVerifiedRef.current(verifiedUser.phone);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر التحقق من الرمز');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="mx-auto mt-8 w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          {otpSent ? <ShieldCheck className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        </div>
        <CardTitle>تحقق من رقم هاتفك</CardTitle>
        <CardDescription>أرسلنا رمزًا إلى واتساب للتأكد من ملكية الطلب.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!otpSent ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="customer-verify-phone">رقم الهاتف</Label>
              <Input
                id="customer-verify-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder={region.example}
              />
            </div>
            <Button className="w-full" onClick={sendCode} disabled={busy !== null}>
              {busy === 'send' ? <Loader2 className="ml-2 h-4 w-4 animate-spin" /> : <MessageCircle className="ml-2 h-4 w-4" />}
              إرسال رمز واتساب
            </Button>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="customer-verify-code">رمز التحقق</Label>
              <Input
                id="customer-verify-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="••••••"
              />
              <p className="text-xs text-muted-foreground" dir="ltr">{normalized.e164}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={verifyCode} disabled={busy !== null || !code.trim()}>
                {busy === 'verify' && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                تأكيد
              </Button>
              <Button
                variant="outline"
                disabled={busy !== null}
                onClick={() => { setOtpSent(false); setCode(''); setError(''); }}
              >
                تغيير الرقم
              </Button>
            </div>
          </>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}