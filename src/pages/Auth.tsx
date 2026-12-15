import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { AuthLayout } from '@/components/AuthLayout';
import { useAuth } from '@/contexts/AuthContext';
import { getPostAuthDestination } from '@/lib/navigation';

type Mode = 'signup' | 'signin' | 'guest' | 'forgot';
const copy = {
  signin: ['Welcome back', 'Sign in to pick up where you left off.'],
  signup: ['Create your account', 'Save your workouts and track your progress.'],
  guest: ['Try FitBox', 'Explore the muscle map without an account. Guest progress stays on this device.'],
  forgot: ['Forgot your password?', 'Enter your account email to get a password reset link.'],
};

export default function Auth() {
  const [mode, selectMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { signUp, signIn, resetPassword, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const postAuthDestination = getPostAuthDestination(location.state) || '/dashboard';
  const member = mode === 'signin' || mode === 'signup';
  const emailId = mode === 'forgot' ? 'recovery-email' : mode + '-email';

  function setMode(next: Mode) {
    if (next === mode) return;
    setError('');
    setNotice('');
    setShowPassword(false);
    setPassword('');
    selectMode(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (mode === 'guest') {
        if (!guestName.trim()) return setError('Please enter a display name.');
        continueAsGuest(guestName.trim());
        navigate(postAuthDestination, { replace: true });
        return;
      }
      if (mode === 'forgot') {
        const result = await resetPassword(email);
        if (!result.success) return setError(result.error || 'Could not send the reset link.');
        setMode('signin');
        setNotice('Check your inbox for a password reset link. It may take a few minutes.');
        return;
      }
      const result = mode === 'signup'
        ? await signUp(email, fullName, username, password)
        : await signIn(email, password);
      if (!result.success) return setError(result.error || 'Please try again.');
      if ('confirmationRequired' in result && result.confirmationRequired) {
        setMode('signin');
        setNotice('Check your inbox and confirm your email before signing in.');
      }
      // PublicRoute restores the requested path after the profile has loaded.
    } catch {
      setError('Could not start your session. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      {!member && <button className="entry-link mb-6" disabled={loading} onClick={() => setMode('signin')}><ArrowLeft size={17}/> Back to Sign In</button>}
      <h1>{copy[mode][0]}</h1>
      <p className="entry-note">{copy[mode][1]}</p>
      {member && (
        <div className="entry-switch" role="group" aria-label="Account access">
          <button aria-pressed={mode === 'signin'} disabled={loading} onClick={() => setMode('signin')}>Sign In</button>
          <button aria-pressed={mode === 'signup'} disabled={loading} onClick={() => setMode('signup')}>Sign Up</button>
        </div>
      )}
      <form key={mode} onSubmit={submit} className={member ? '' : 'mt-6'} aria-busy={loading}>
        {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
        {mode === 'guest' ? (
          <div>
            <label htmlFor="guest-name">Display name</label>
            <input id="guest-name" autoComplete="nickname" placeholder="What should we call you?" maxLength={40} required value={guestName} onChange={e => setGuestName(e.target.value)} />
          </div>
        ) : (
          <div>
            <label htmlFor={emailId}>Email address</label>
            <div className="entry-field">
              <Mail aria-hidden />
              <input id={emailId} type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" placeholder="you@example.com" required disabled={loading} value={email} onChange={e => setEmail(e.target.value)} />
            </div>
          </div>
        )}
        {mode === 'signup' && <>
          <div>
            <label htmlFor="signup-fullname">Full name</label>
            <input id="signup-fullname" autoComplete="name" placeholder="Your full name" required disabled={loading} value={fullName} onChange={e => setFullName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="signup-username">Username</label>
            <input id="signup-username" autoComplete="username" autoCapitalize="none" placeholder="Choose a username" required disabled={loading} maxLength={30} value={username} onChange={e => setUsername(e.target.value)} aria-describedby="username-help"/>
            <small id="username-help">3–30 letters, numbers, underscores or hyphens</small>
          </div>
        </>}
        {member && <div>
          <div className="flex justify-between items-baseline">
            <label htmlFor={mode + '-password'}>Password</label>
            {mode === 'signin' && <button className="entry-link" type="button" disabled={loading} onClick={() => setMode('forgot')}>Forgot password?</button>}
          </div>
          <div className="entry-field">
            <LockKeyhole aria-hidden />
            <input id={mode + '-password'} type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'} required disabled={loading} value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="entry-eye" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff /> : <Eye />}</button>
          </div>
        </div>}
        {error && <p role="alert" className="entry-error">{error}</p>}
        <button className="entry-action" type="submit" disabled={loading}>
          {loading ? <><Loader2 size={18} className="animate-spin"/> Please wait</> : <>{{signin:'Sign In', signup:'Create Account', guest:'Continue', forgot:'Send Reset Link'}[mode]} <ArrowRight size={19}/></>}
        </button>
      </form>
      {member && <>
        <div className="entry-divider">or</div>
        <button className="entry-guest" disabled={loading} onClick={() => setMode('guest')}><UserRound size={18}/>Continue as Guest</button>
      </>}
    </AuthLayout>
  );
}
