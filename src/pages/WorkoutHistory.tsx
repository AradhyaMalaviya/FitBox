import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useWorkout } from '@/contexts/WorkoutContext';
import { hasOlderHistory, importOlderHistory, useHistoryOwner, summary, useEditHistory, useWorkoutHistory, exerciseKey, type Session } from '@/hooks/useWorkoutHistory';

const panel = 'rounded-2xl border bg-card p-5 space-y-4';
const date = (s: Session) => format(new Date(s.startedAt), 'EEE, d MMM yyyy · HH:mm');

function HistoryList({ history }: { history: Session[] }) {
  const [day, setDay] = useState('');
  const [search, setSearch] = useState('');
  const matches = history.filter(item =>
    (!day || format(new Date(item.startedAt), 'yyyy-MM-dd') === day) &&
    (!search || item.exercises.some(e => e.exerciseName.toLowerCase().includes(search.trim().toLowerCase()))));
  const bests = new Map<string, { name: string; weight: number; reps: number }>();
  for (const session of history) {
    for (const exercise of session.exercises) {
      const key = exerciseKey(exercise);
      for (const { weight, reps } of exercise.sets) {
        const best = bests.get(key);
        if (!best || weight > best.weight || (weight === best.weight && reps > best.reps)) {
          bests.set(key, { name: exercise.exerciseName, weight, reps });
        }
      }
    }
  }

  return <>
    <h1 className="text-3xl font-bold">Workout history</h1>
    {!history.length ? <div className={panel}>
      <p>Finish your first workout to see your sets and personal bests here.</p>
      <Button asChild><Link to="/workout/active">Start a workout</Link></Button>
    </div> : <>
      <details className={panel}>
        <summary className="cursor-pointer font-semibold">Personal bests · heaviest sets</summary>
        {[...bests].map(([key, best]) => <p key={key} className="flex justify-between gap-3">
          {best.name}<strong>{best.weight} kg × {best.reps}</strong>
        </p>)}
      </details>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input type="date" aria-label="Workout date" value={day} onChange={e => setDay(e.target.value)} />
        <Input type="search" aria-label="Exercise" placeholder="Filter by exercise" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {!matches.length && <p>No sessions match these filters.</p>}
      {matches.map(session => <Link key={session.id} to={'/history/' + session.id} className={panel + ' block hover:border-primary'}>
        <span className="text-sm text-muted-foreground">{date(session)}</span>
        <h2 className="text-xl font-semibold break-words">{session.name}</h2>
        <p className="text-sm">{session.exercises.map(e => e.exerciseName).join(' · ')}</p>
      </Link>)}
    </>}
  </>;
}

function Detail({ session, older }: { session: Session; older: Session[] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { launchPlannedWorkout } = useWorkout();
  const edit = useEditHistory();
  const [editing, setEditing] = useState<string>();
  const stats = summary(session, older);
  const done = () => setEditing(undefined);
  return <>
    {location.state?.completed && <p className="text-primary font-bold">Workout completed!</p>}
    <section className={panel}>
      <p className="text-sm text-muted-foreground">{date(session)}</p>
      {editing === 'name' ? <form className="flex gap-2" onSubmit={event => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get('name')).trim();
        if (name) edit.mutate({ action: 'rename', session, name }, { onSuccess: done });
      }}>
        <Input required pattern=".*\S.*" name="name" aria-label="Workout name" defaultValue={session.name} />
        <Button disabled={edit.isPending}>Save</Button>
        <Button type="button" variant="ghost" onClick={done}>Cancel</Button>
      </form> : <div className="flex items-center justify-between gap-2">
        <h1 className="min-w-0 break-words text-2xl font-bold">{session.name}</h1>
        <Button variant="ghost" disabled={edit.isPending} onClick={() => setEditing('name')}>Rename</Button>
      </div>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Object.entries({
          Minutes: stats.minutes, Exercises: session.exercises.length, Sets: stats.sets,
          Reps: stats.reps, 'Volume (kg)': stats.volume.toLocaleString(), 'Weight records': stats.records.length,
        }).map(([label,value]) => <div key={label} className="rounded-xl bg-muted p-3">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-bold">{value}</dd>
        </div>)}
      </dl>
      {stats.records.length > 0 && <p className="text-primary">Heaviest so far · {stats.records.join(', ')}</p>}
      {stats.change !== null && <p>{stats.change}% volume change from the previous workout with these exercises</p>}
      <Button disabled={!session.exercises.length || edit.isPending} onClick={() => launchPlannedWorkout(session.name,
        session.exercises.map(e => ({ id: e.exerciseId ?? '', name: e.exerciseName, previousSets: e.sets })))}>
        Repeat workout
      </Button>
    </section>
    {edit.isError && <p role="alert" className="sticky top-3 bg-card p-3 text-destructive">Could not save this change. Check storage or your connection and retry.</p>}
    {session.exercises.map(e => <section className={panel} key={e.id}>
      <h2 className="font-bold">{e.exerciseName}</h2>
      {e.sets.map(set => editing === set.id ?
        <form key={set.id} className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          edit.mutate({ action: 'correct', session, logId: e.id, setId: set.id,
            weight: Number(data.get('weight')), reps: Number(data.get('reps')) }, { onSuccess: done });
        }}>
          <label>Kg<Input className="w-24" type="number" name="weight" required min="0" step="any" defaultValue={set.weight} /></label>
          <label>Reps<Input className="w-24" type="number" name="reps" required min="0" step="1" defaultValue={set.reps} /></label>
          <Button disabled={edit.isPending}>Save set</Button>
          <Button variant="ghost" type="button" onClick={done}>Cancel</Button>
        </form> :
        <div className="flex items-center justify-between gap-2" key={set.id}>
          <span>Set {set.setNumber}</span><strong>{set.weight} kg × {set.reps}</strong>
          <Button variant="outline" disabled={edit.isPending} onClick={() => setEditing(set.id)}>Edit</Button>
        </div>)}
    </section>)}
    <Button variant="destructive" disabled={edit.isPending} onClick={() => {
      if (window.confirm('Permanently delete this workout and all its sets?')) {
        edit.mutate({ action: 'delete', session }, { onSuccess: () => navigate('/history', { replace: true }) });
      }
    }}>Delete workout</Button>
  </>;
}

export default function WorkoutHistory() {
  const { guestKey } = useHistoryOwner();
  const [importError, setImportError] = useState(false);
  const { sessionId } = useParams();
  const { data, isError, refetch } = useWorkoutHistory();
  const index = data?.findIndex(s => s.id === sessionId) ?? -1;
  return <main className="mx-auto min-h-screen max-w-3xl space-y-5 px-4 pt-8 pb-32">
    <nav className="flex justify-between font-semibold text-primary">
      <Link to="/dashboard">← Dashboard</Link>
      {sessionId && <Link to="/history">All workouts</Link>}
    </nav>
    {guestKey && !sessionId && hasOlderHistory() && <Button variant="outline" onClick={() => {
      if (!window.confirm('Only continue if the older guest workouts on this device belong to you. Move them into this guest session and keep the newest 20 workouts overall?')) return;
      try {
        importOlderHistory(guestKey);
        setImportError(false);
        void refetch();
      } catch { setImportError(true); }
    }}>Import older guest history</Button>}
    {importError && <p role="alert">Import incomplete. Check browser storage and retry.</p>}
    {isError ? <p role="alert">History unavailable. <Button onClick={() => refetch()}>Retry</Button></p>
      : !data ? <p>Loading history…</p>
      : !sessionId ? <HistoryList history={data} />
      : index < 0 ? <p>Workout unavailable in this profile.</p>
      : <Detail key={sessionId} session={data[index]} older={data.slice(index + 1)} />}
  </main>;
}
