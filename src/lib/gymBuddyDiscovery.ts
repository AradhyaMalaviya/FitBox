import type { GymBuddyCandidate } from "./gymBuddyTypes";

export const emptyFilters = { goal: "", level: "", time: "", split: "" };
export type BuddyFilters = typeof emptyFilters;

export function trainingLabel(value: string) {
  if (!value) return "Not specified";
  if (value === "push_pull_legs") return "Push / Pull / Legs";
  if (value === "upper_lower") return "Upper / Lower";
  return value.replace(/_/g, " ").replace(/^\w/, first => first.toUpperCase());
}

export function filterPartners(candidates: GymBuddyCandidate[], query: string, filters: BuddyFilters) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return candidates.filter(person => {
    const searchable = [person.display_name, person.gym_location].join(" ").toLowerCase();
    return words.every(word => searchable.includes(word))
      && (!filters.level || filters.level === person.experience_level)
      && (!filters.goal || person.fitness_goals?.some(goal => goal === filters.goal))
      && (!filters.split || person.workout_split === filters.split)
      && (!filters.time || person.preferred_timings?.some(time => time === filters.time || time === "flexible"));
  });
}
