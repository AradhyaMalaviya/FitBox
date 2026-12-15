import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '@/components/AuthLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { resetPasswordSchema } from '@/lib/authSchemas';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { loading, recovering, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  async function update(event: FormEvent) {
    event.preventDefault();
    if (!recovering || saving) return;
    const check = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!check.success) return setError(check.error.issues[0].message);
    setSaving(true);
    setError('');
    try {
      const result = await supabase.auth.updateUser({ password });
      if (result.error) throw result.error;
      toast({ title: 'Password updated', description: 'Use your new password next time you sign in.' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthLayout>
      <h1>Reset your password</h1>
      {loading ? <p role="status" className="entry-note">Checking your link…</p> :
        !recovering && !saving ? <>
          <p className="entry-note mb-6" role="alert">This link is invalid or has expired. Request a new link from the sign-in page.</p>
          {user && !user.isGuest ? <button className="entry-action" onClick={() => navigate('/dashboard')}>Back to Dashboard</button>
            : <button className="entry-action" onClick={() => navigate('/auth')}>Back to Sign In</button>}
        </> : <>
          <p className="entry-note mb-6">Choose a new password with at least 8 characters.</p>
          <form onSubmit={update}>
            <div>
              <label htmlFor="password">New password</label>
              <div className="entry-field">
                <input style={{paddingLeft:14}} required id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
                <button className="entry-eye" type="button" aria-label={showPassword ? 'Hide passwords' : 'Show passwords'} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff/> : <Eye/>}</button>
              </div>
            </div>
            <div>
              <label htmlFor="confirmPassword">Confirm new password</label>
              <input required id="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
            </div>
            {error && <p role="alert" className="entry-error">{error}</p>}
            <button type="submit" disabled={saving} className="entry-action">{saving ? 'Updating…' : 'Update Password'} <ArrowRight size={18}/></button>
          </form>
        </>}
    </AuthLayout>
  );
}
