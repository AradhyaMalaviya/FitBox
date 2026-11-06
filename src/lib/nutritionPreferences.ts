import type { UserPreferencePayload } from './onboarding';

export interface NutritionProfile {
  gender: string;
  age: string;
  weight: string;
  height: string;
  goal: string;
  dietaryPreference: string;
  activityLevel: string;
}

interface NutritionPreference {
  data: NutritionProfile;
  updatedAt: string;
}

type ProfileCache = {
  nutrition: NutritionPreference;
  onboarding: UserPreferencePayload;
};

function cacheKey(kind: keyof ProfileCache, owner: string) {
  return `fitbox:${kind}:${owner}`;
}

export function readProfileCache<K extends keyof ProfileCache>(kind: K, owner: string): ProfileCache[K] | null {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(kind, owner)) ?? 'null');
  } catch (error) {
    console.warn(`Could not read cached ${kind} preferences:`, error);
    return null;
  }
}

export function writeProfileCache<K extends keyof ProfileCache>(kind: K, owner: string, value: ProfileCache[K]) {
  try {
    localStorage.setItem(cacheKey(kind, owner), JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`Could not cache ${kind} preferences:`, error);
    return false;
  }
}

export function readLegacyOnboarding(profileId: string | undefined): UserPreferencePayload | null {
  if (!profileId) return null;
  try {
    const legacy = JSON.parse(localStorage.getItem('fitbox:onboarding') ?? 'null');
    return legacy?.userId === profileId ? legacy : null;
  } catch {
    return null;
  }
}

export function hasNutritionProfile(data: NutritionProfile | null | undefined): data is NutritionProfile {
  return Boolean(data && [data.weight, data.height, data.age].every(value => Number.isFinite(Number(value)) && Number(value) > 0));
}

export function newerPreference<T>(local: T | null, localTime: string | undefined, cloud: T | null, cloudTime: string | undefined) {
  const timestamp = (value: string | undefined) => Date.parse(value ?? '') || 0;
  return local && (!cloud || timestamp(localTime) > timestamp(cloudTime)) ? local : cloud;
}
