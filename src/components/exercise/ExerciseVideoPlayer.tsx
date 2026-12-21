import { useEffect, useRef, useState } from "react";
import { Maximize2, Pause, Play, StepForward, RotateCcw } from "lucide-react";
import type { Exercise } from "@/data/exercises";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { BiomechanicalVisualizer } from "./BiomechanicalVisualizer";
import { cn } from "@/lib/utils";

interface Props {
  exercise: Pick<Exercise, "name" | "muscleGroup" | "poster" | "video" | "mid" | "end">;
  className?: string;
  compact?: boolean;
  paused?: boolean;
  diagram?: { modelGender: "male" | "female"; viewAngle: "front" | "side"; close: () => void };
}

export function ExerciseVideoPlayer(props: Props) {
  return <ErrorBoundary key={props.exercise.name + props.exercise.poster}
    fallback={<img src={props.exercise.poster} loading="lazy" alt={props.exercise.name} className="h-full w-full object-contain"/>}>
    <Demo {...props}/>
  </ErrorBoundary>;
}

function Demo({exercise, className, compact, paused, diagram}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const movie = useRef<HTMLVideoElement>(null);
  const [visible,setVisible] = useState(false);
  const [reduced,setReduced] = useState(true);
  const [manual,setManual] = useState<boolean>();
  const [blocked,setBlocked] = useState(false);
  const [failed,setFailed] = useState(false);
  const [failedFrames,setFailedFrames] = useState<string[]>([]);
  const [ready,setReady] = useState(false);
  const [frame,setFrame] = useState(0);
  const [slow,setSlow] = useState(false);
  const {video,poster,mid,end,name} = exercise;
  const frames = [poster,mid,end].filter((v):v is string=>!!v && !failedFrames.includes(v));
  const position = frame < frames.length ? frame : 0;
  const sequence = frames.length > 1;
  const schematic = poster?.endsWith(".svg");
  const moving = !!(video || sequence) && visible && !blocked && !failed && (manual ?? (!paused && !reduced));
  const [loaded,setLoaded] = useState(false);

  useEffect(()=>{
    const target = box.current!;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const preference = () => {setReduced(media.matches); setManual(undefined);};
    preference();
    media.addEventListener("change",preference);
    let inside = !("IntersectionObserver" in window);
    // Let the playback effect pause on cleanup. Pausing here can reject a
    // pending play() before React has invalidated it during a rapid scroll.
    const update = () => setVisible(inside && !document.hidden);
    const observer = inside ? null : new IntersectionObserver(([entry])=>{
      inside = entry.isIntersecting && entry.intersectionRatio >= 0.12;
      update();
    },{threshold:[0,0.12]});
    observer?.observe(target);
    update();
    document.addEventListener("visibilitychange",update);
    return ()=>{
      media.removeEventListener("change",preference);
      document.removeEventListener("visibilitychange",update);
      observer?.disconnect();
    };
  },[]);
  useEffect(()=>{setManual(undefined);},[paused]);
  useEffect(()=>{
    // A short delay avoids starting downloads for cards passed during a fast scroll.
    if (!visible || diagram) {setLoaded(false); setReady(false); return;}
    if (moving) {
      const id = window.setTimeout(()=>setLoaded(true), compact ? 120 : 0);
      return ()=>clearTimeout(id);
    }
  },[visible,moving,compact,diagram]);
  useEffect(()=>{
    const el = movie.current;
    if (!el || !moving || !loaded || diagram) return;
    let current = true;
    el.muted = true;
    el.playbackRate = slow ? 0.5 : 1;
    void el.play().catch((error: unknown)=>{
      if (!current || !el.isConnected || document.hidden) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      el.pause();
      setBlocked(true);
      setReady(false);
    });
    return ()=>{current=false; el.pause();};
  },[loaded,moving,slow,diagram]);
  useEffect(()=>{
    if (!moving || !loaded || !sequence || diagram) return;
    const timer = window.setInterval(()=>setFrame(f=>(f+1)%frames.length),slow ? 3000 : 1500);
    return ()=>clearInterval(timer);
  },[loaded, moving, sequence, frames.length, slow, diagram]);

  function toggle() {
    if (failed) setFailed(false);
    setBlocked(false);
    setManual(!moving);
    if (!moving) {
      setLoaded(true);
      // A previously blocked player needs play() inside the user gesture.
      if (movie.current) void movie.current.play().catch(()=>{});
    }
  }
  const label = failed ? "Retry" : moving ? "Pause" : "Play";
  const control = "grid place-items-center rounded-full bg-slate-950/80 text-white border border-white/20 w-9 h-9 hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white";
  return <div ref={box} data-demo={name} className={cn("relative w-full aspect-video overflow-hidden bg-[#0b1019]",className)}>
    {(diagram || !poster) && visible ? <BiomechanicalVisualizer exercise={exercise} modelGender={diagram?.modelGender}
      viewAngle={diagram?.viewAngle} hasVideo={!!poster} onSwitchToVideo={diagram?.close}/> :
      <>
        {visible && frames.map((src,i)=> (i===0 || loaded || position===i) &&
          <img key={src} src={src} alt={name + (end ? " · position "+(i+1) : " demonstration")}
            loading="lazy" decoding="async" aria-hidden={position!==i || ready}
            className={cn("absolute inset-0 w-full h-full object-contain motion-safe:transition-opacity motion-safe:duration-200",
              schematic && "pb-11",
              position===i && !ready ? "opacity-100" : "opacity-0")}
            onError={()=>setFailedFrames(f=>f.includes(src) ? f : [...f,src])} />)}
        {visible && video && loaded && !failed &&
          <video ref={movie} src={video} aria-label={name+" demonstration"} autoPlay={moving} loop muted playsInline
            preload="none" poster={frames[0]} className={cn("absolute inset-0 w-full h-full object-contain", !ready && "opacity-0")}
            onPlaying={event=>{if (!moving) event.currentTarget.pause(); else setReady(true);}}
            onError={()=>{setReady(false);setFailed(true);}}/>}
        {(!poster || (!frames.length && !ready)) && <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm bg-card">{name} · Preview unavailable</div>}
        {sequence && <span className={cn("absolute left-2 rounded-md bg-black/70 text-[11px] font-medium text-white px-2 py-1", schematic ? "bottom-3" : "top-2")}>{position+1} / {frames.length}</span>}
        {failed && <span role="status" className="absolute left-2 top-2 text-white bg-black/75 rounded px-2 py-1 text-xs">{frames.length ? "Video unavailable · Still image" : "Video unavailable"}</span>}
        {poster && <div className="absolute z-10 bottom-2 right-2 flex gap-1.5 items-center">
          {!compact && (video || sequence) && <button type="button" aria-label="Half speed" aria-pressed={slow}
            onClick={()=>setSlow(v=>!v)} className={cn(control,"text-xs font-semibold")}>{slow?"½×":"1×"}</button>}
          {sequence && <button type="button" className={control} aria-label={"Next position for "+name}
            onClick={()=>{setManual(false);setFrame((position+1)%frames.length);}}><StepForward size={16}/></button>}
          {(video || sequence) && <button type="button" aria-label={label+" "+name} title={label} className={control} onClick={toggle}>
            {failed?<RotateCcw size={16}/>:moving?<Pause size={15} fill="currentColor"/>:<Play size={15} fill="currentColor"/>}
          </button>}
          {!compact && document.fullscreenEnabled && <button type="button" aria-label="Toggle fullscreen" className={control} onClick={()=>{
            if (document.fullscreenElement) void document.exitFullscreen().catch(()=>{});
            else void box.current?.requestFullscreen?.().catch(()=>{});
          }}><Maximize2 size={16}/></button>}
        </div>}
      </>}
  </div>;
}
