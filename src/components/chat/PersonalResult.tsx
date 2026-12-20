import { useEffect, useRef, useState } from 'react';
import type { Answer } from '@/lib/ai/personalCoach';
import { useLibrary } from '@/lib/services/workoutRoutineService';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { supabaseUrl, supabasePublishableKey } from '@/lib/env';
import { readCoachStream } from '@/lib/ai/chatSupport';
import { privacyReply, sensitiveText } from '../../../supabase/functions/_shared/chatPrivacy';
import { ChatText } from './ChatText';

export function PersonalResult({ result, cloud }: { result: Answer; cloud: boolean }) {
  const library = useLibrary();
  const { authUserId, user } = useAuth();
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [explanation, setExplanation] = useState('');
  const pending = useRef<AbortController | null>(null);
  const { aggregate, preview } = result;
  useEffect(() => () => pending.current?.abort(), []);

  async function explain() {
    if (!aggregate || !cloud || pending.current || !authUserId || user?.isGuest) return;
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 35000);
    setBusy(true);
    setFeedback('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user.id !== authUserId || controller.signal.aborted) throw new Error();
      const response = await fetch(supabaseUrl + '/functions/v1/fitness-chat', {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', apikey: supabasePublishableKey, Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ messages: [{ role: 'user', content:
          'Explain this workout summary in two sentences with one practical observation. Use only these numbers. ' + aggregate }] }),
      });
      if (response.status === 429) {
        setFeedback('FitBox Assistant is busy. Retry in a minute.');
        return;
      }
      if (!response.ok || !response.body) throw new Error();
      const reply = await readCoachStream(response.body, () => {});
      setExplanation(sensitiveText(reply) ? privacyReply : reply);
    } catch {
      setFeedback('Could not get an explanation. Your local results are still available.');
    } finally {
      clearTimeout(timer);
      pending.current = null;
      setBusy(false);
    }
  }

  function confirm(replace: boolean) {
    if (!preview || finished || user?.isGuest || !authUserId) return;
    const { workout, original, dayIndex } = preview;
    if (replace && (!original || !window.confirm("Replace today’s saved split exercises with this preview? Your active workout stays unchanged."))) return;
    const saved = replace && original ? library.applyCoachDay(original, dayIndex, workout) : library.saveUserCustomWorkout(workout);
    if (!saved.success) {
      setFeedback(replace ? 'Plan changed or storage unavailable. Check your split and ask again.' : saved.message);
      return;
    }
    if (!replace) window.dispatchEvent(new Event('fitbox:coach-library'));
    setFinished(true);
    setFeedback(replace ? 'Updated today’s saved split.' : 'Copy saved to your workout library.');
  }

  return <div className="space-y-2 text-xs">
    <span className="font-semibold text-primary">Personal · calculated on this device</span>
    <ChatText text={result.text}/>
    {preview && !finished && <div className="flex flex-wrap gap-1">
      <Button size="sm" onClick={() => confirm(false)}>Save a copy</Button>
      {preview.original && <Button variant="outline" size="sm" onClick={() => confirm(true)}>Replace today’s plan</Button>}
      <Button variant="ghost" size="sm" onClick={() => { setFinished(true); setFeedback('Preview dismissed. Nothing changed.'); }}>Dismiss</Button>
    </div>}
    {cloud && aggregate && !explanation && <details>
      <summary className="cursor-pointer font-medium text-primary">Get an AI explanation</summary>
      <p className="py-2">Only this summary will go to FitBox Assistant</p>
      <p className="mb-2 border-l-2 pl-2">{aggregate}</p>
      <Button size="sm" disabled={busy} onClick={explain}>{busy ? 'Explaining…' : 'Share summary and explain'}</Button>
    </details>}
    {explanation && <div className="border-t pt-2"><strong>FitBox Assistant</strong><ChatText text={explanation}/></div>}
    {feedback && <p role="status">{feedback}</p>}
    <Link className="block text-primary underline" to={preview ? '/workouts' : '/history'}>{preview ? 'Workout library' : 'Workout history'}</Link>
  </div>;
}
