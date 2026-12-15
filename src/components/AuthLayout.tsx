import type { ReactNode } from "react";
import { Dumbbell, ScanLine, ChartNoAxesColumn, Utensils } from "lucide-react";
import gym from "@/assets/fitness-hero.jpg";
import "./auth-layout.css";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="entry">
      <section className="entry-photo" aria-label="FitBox">
        <img src={gym} alt="" />
        <div className="entry-brand"><Dumbbell strokeWidth={2.6} />FITBOX</div>
        <div className="entry-story">
          <div className="entry-kicker">Fitness for India</div>
          <h2>Train with<br /><em>purpose.</em></h2>
          <p>Pick a muscle, build a workout and plan your next meal with foods you know.</p>
          <ul>
            <li><ScanLine />Muscle map</li>
            <li><ChartNoAxesColumn />Workout log</li>
            <li><Utensils />Indian meals</li>
          </ul>
        </div>
      </section>
      <section className="entry-panel"><div className="entry-content">{children}</div></section>
    </main>
  );
}
