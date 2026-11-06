import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock, Utensils, Droplets, Pill, Download, ArrowRightLeft, IndianRupee } from "lucide-react";
import {
  getFoodsByMealRole,
  bulkingDayPlan,
  cuttingDayPlan,
  proteinSwaps,
  type FoodItem,
  type DietType,
  type MealPlanItem
} from "@/data/indianFoodDatabase";
import type { UserPreferencePayload } from "@/lib/onboarding";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import {
  hasNutritionProfile, newerPreference, readLegacyOnboarding, readProfileCache,
  writeProfileCache, type NutritionProfile,
} from "@/lib/nutritionPreferences";
import { createAllergenFilter } from "@/lib/foodAllergens";

type CloudPreferences = Partial<UserPreferencePayload> & {
  nutrition?: NutritionProfile;
  nutritionUpdatedAt?: string;
  onboardingUpdatedAt?: string;
};

const NutritionRoadmap = () => {
  const [searchParams] = useSearchParams();
  const planType = searchParams.get("type") || "workout";
  const { user, session } = useAuth();
  const owner = user?.isGuest ? "guest" : session?.user.id === user?.authUserId ? user?.authUserId : undefined;
  const legacyOwner = user?.id;
  const [profileData, setProfileData] = useState<{
    owner: string;
    nutrition: NutritionProfile | null;
    onboarding: UserPreferencePayload | null;
  } | null>(null);

  useEffect(() => {
    if (!owner) return;
    let isMounted = true;

    const loadData = async () => {
      const local = readProfileCache("nutrition", owner);
      const localOnboarding = readProfileCache("onboarding", owner) ?? readLegacyOnboarding(legacyOwner);
      let prefs: CloudPreferences | null = null;
      if (owner !== "guest") {
        try {
          const { data, error } = await supabase.from("profiles").select("preferences")
            .eq("auth_user_id", owner).maybeSingle();
          if (error) console.warn("Could not load nutrition preferences:", error.message);
          prefs = data?.preferences as CloudPreferences | null;
        } catch (error) {
          console.warn("Could not load nutrition preferences:", error);
        }
      }
      if (!isMounted) return;

      const cloudNutrition = hasNutritionProfile(prefs?.nutrition) ? prefs.nutrition : null;
      const nutrition = newerPreference(
        hasNutritionProfile(local?.data) ? local.data : null,
        local?.updatedAt, cloudNutrition, prefs?.nutritionUpdatedAt,
      );
      if (cloudNutrition && nutrition === cloudNutrition) {
        writeProfileCache("nutrition", owner, { data: cloudNutrition, updatedAt: prefs?.nutritionUpdatedAt ?? "" });
      }

      const cloudOnboarding = prefs?.diet && prefs?.meals ? prefs as UserPreferencePayload : null;
      const onboarding = newerPreference(localOnboarding, localOnboarding?.createdAt, cloudOnboarding,
        prefs?.onboardingUpdatedAt ?? cloudOnboarding?.createdAt);
      if (onboarding) writeProfileCache("onboarding", owner, onboarding);

      setProfileData({ owner, nutrition, onboarding });
    };
    void loadData();
    return () => { isMounted = false; };
  }, [owner, legacyOwner]);

  const onboardingData = profileData?.owner === owner ? profileData?.onboarding : null;
  let userData = profileData?.owner === owner ? profileData?.nutrition : null;
  if (!userData && onboardingData) {
    const tags = onboardingData.inspiration?.tags ?? [];
    userData = {
      gender: "male",
      age: "25",
      height: "175",
      weight: "70",
      goal: tags.some(tag => tag.includes("shredded") || tag.includes("cut"))
        ? "cutting"
        : tags.some(tag => tag.includes("bulk")) ? "bulk" : "recomp",
      dietaryPreference: onboardingData.diet?.type ?? "omnivore",
      activityLevel: "moderate",
    };
  }

  const allergens = createAllergenFilter(onboardingData?.meals?.avoidAllergens ? onboardingData.meals.allergies : []);

  const calculateNutrition = (data: NutritionProfile) => {
    const parsedWeight = parseFloat(data.weight);
    const weight = isNaN(parsedWeight) || parsedWeight <= 0 ? 70 : parsedWeight;
    const parsedHeight = parseFloat(data.height);
    const height = isNaN(parsedHeight) || parsedHeight <= 0 ? 175 : parsedHeight;
    const parsedAge = parseFloat(data.age);
    const age = isNaN(parsedAge) || parsedAge <= 0 ? 25 : parsedAge;

    let tdee: number;

    // Use specific calorie target if configured during onboarding
    if (onboardingData?.diet?.calorieTarget && Number(onboardingData.diet.calorieTarget) > 1000) {
      tdee = Number(onboardingData.diet.calorieTarget);
    } else {
      const bmr = data.gender === "male"
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;

      const activityMultiplier = data.activityLevel === "sedentary" ? 1.2
        : data.activityLevel === "moderate" ? 1.55 : 1.725;

      tdee = bmr * activityMultiplier;

      if (data.goal === "bulk") tdee += 500;
      else if (data.goal === "lean-bulk") tdee += 250;
      else if (data.goal === "cutting") tdee -= 500;
      // recomp preserves TDEE maintenance
    }

    const protein = Math.round(weight * 2.2);
    const fats = Math.round((tdee * 0.25) / 9);
    const carbs = Math.max(0, Math.round((tdee - (protein * 4) - (fats * 9)) / 4));

    return { calories: Math.round(tdee), macros: { protein, carbs, fats } };
  };

  const getDietType = (): DietType => {
    const preference = userData?.dietaryPreference || onboardingData?.diet?.type;
    if (preference === "vegan") return "vegan";
    if (preference === "vegetarian" || preference === "veg") return "veg";
    return "non-veg";
  };

  const getPersonalizedDayPlan = (goal: string, dietType: DietType): MealPlanItem[] => {
    const isBulk = goal === "bulk" || goal === "lean-bulk";

    if (dietType === "vegan") {
      return isBulk
        ? [
            { meal: 'Breakfast', time: '7-8 AM', foods: 'Sprouted moong cheela (2-3) + tofu bhurji (100g) + green tea', protein: '30-35g', calories: '~520 kcal' },
            { meal: 'Mid-morning', time: '10-11 AM', foods: 'Banana + 2 tbsp peanut butter on 2 multigrain rotis', protein: '~16g', calories: '~380 kcal' },
            { meal: 'Lunch', time: '1-2 PM', foods: 'Soya chunk curry (60g dry) + 2 cups brown rice + fresh kachumber salad', protein: '~45g', calories: '~620 kcal' },
            { meal: 'Pre-workout', time: '4-5 PM', foods: 'Roasted chana (50g) + 3-4 dates + black coffee', protein: '~13g', calories: '~260 kcal' },
            { meal: 'Post-workout', time: '7-8 PM', foods: 'High-protein sattu drink (60g sattu) + soy milk smoothie', protein: '~32g', calories: '~450 kcal' },
            { meal: 'Dinner', time: '9-10 PM', foods: 'Rajma / Chole chawal (1.5 bowls) + steamed spinach & carrots', protein: '~26g', calories: '~540 kcal' },
            { meal: 'Late snack', time: '10-11 PM', foods: 'Roasted peanuts (30g) + makhana (fox nuts)', protein: '~11g', calories: '~210 kcal' }
          ]
        : [
            { meal: 'Breakfast', time: '7-8 AM', foods: 'Besan & sprouted moong cheela + mint chutney + unsweetened green tea', protein: '~24g', calories: '~310 kcal' },
            { meal: 'Mid-morning', time: '10-11 AM', foods: 'Roasted chana (35g) + lemon water with chia seeds', protein: '~12g', calories: '~160 kcal' },
            { meal: 'Lunch', time: '1-2 PM', foods: 'Tofu & vegetable stir-fry (150g tofu) + 1 bowl yellow moong dal + 1 jowar roti', protein: '~34g', calories: '~420 kcal' },
            { meal: 'Snack', time: '4-5 PM', foods: 'Sprouted moong & kala chana chaat + cucumber & tomato', protein: '~14g', calories: '~150 kcal' },
            { meal: 'Dinner', time: '7-8 PM', foods: 'Soya chunk & broccoli stir-fry (50g dry soya) + large cucumber salad', protein: '~32g', calories: '~330 kcal' }
          ];
    }

    if (dietType === "veg") {
      return isBulk
        ? [
            { meal: 'Breakfast', time: '7-8 AM', foods: 'Paneer stuffed paratha (120g paneer) + 1 cup fresh curd + almonds', protein: '~35g', calories: '~620 kcal' },
            { meal: 'Mid-morning', time: '10-11 AM', foods: 'Banana + peanut butter on toast + 200 ml milk', protein: '~16g', calories: '~350 kcal' },
            { meal: 'Lunch', time: '1-2 PM', foods: 'Soya chunk curry (50g dry) + 2 rotis + 1 bowl dal + fresh curd', protein: '~46g', calories: '~630 kcal' },
            { meal: 'Pre-workout', time: '4-5 PM', foods: 'Roasted chana (50g) + warm jaggery milk', protein: '~14g', calories: '~240 kcal' },
            { meal: 'Post-workout', time: '7-8 PM', foods: 'Paneer bhurji (150g) + 1.5 cups jeera rice', protein: '~36g', calories: '~600 kcal' },
            { meal: 'Dinner', time: '9-10 PM', foods: 'Rajma / Dal makhani + 2 rotis + salad', protein: '~25g', calories: '~520 kcal' },
            { meal: 'Late snack', time: '10-11 PM', foods: 'Roasted chana + 1 glass warm turmeric milk', protein: '~14g', calories: '~220 kcal' }
          ]
        : [
            { meal: 'Breakfast', time: '7-8 AM', foods: 'Sprouted moong cheela + 80g low-fat paneer + green tea', protein: '~28g', calories: '~340 kcal' },
            { meal: 'Mid-morning', time: '10-11 AM', foods: 'Roasted chana (30g) + 1 glass cold chaas (buttermilk)', protein: '~13g', calories: '~160 kcal' },
            { meal: 'Lunch', time: '1-2 PM', foods: 'Yellow dal (moong) + 1 multigrain roti + cucumber curd + 80g paneer salad', protein: '~36g', calories: '~440 kcal' },
            { meal: 'Snack', time: '4-5 PM', foods: 'Fresh curd (150g) + roasted flaxseeds & cucumber sticks', protein: '~10g', calories: '~110 kcal' },
            { meal: 'Dinner', time: '7-8 PM', foods: 'Soya chunks & capsicum stir-fry (50g dry) + steamed greens', protein: '~34g', calories: '~320 kcal' }
          ];
    }

    // Default omnivore/non-veg
    return isBulk ? bulkingDayPlan : cuttingDayPlan;
  };

  const getFilteredFoods = (role: string): FoodItem[] => {
    const dietType = getDietType();
    const allFoodsForRole = getFoodsByMealRole(role as Parameters<typeof getFoodsByMealRole>[0])
      .filter(food => allergens.permits(food.name, food.hindiName, food.serving, food.notes, ...(food.tags ?? [])));

    if (dietType === "vegan") {
      return allFoodsForRole.filter(f => f.dietType === "vegan");
    }
    if (dietType === "veg") {
      return allFoodsForRole.filter(f => f.dietType === "veg" || f.dietType === "vegan");
    }
    return allFoodsForRole;
  };

  const FoodCard = ({ food }: { food: FoodItem }) => (
    <div className="bg-card/50 border border-border/50 rounded-lg p-3 hover:bg-card/80 transition-colors">
      <div className="flex justify-between items-start mb-2">
        <h5 className="font-medium text-sm">{food.name}</h5>
        <span className={`text-xs px-2 py-0.5 rounded-full ${food.dietType === 'vegan' ? 'bg-green-500/20 text-green-400' :
            food.dietType === 'veg' ? 'bg-emerald-500/20 text-emerald-400' :
              'bg-red-500/20 text-red-400'
          }`}>
          {food.dietType === 'non-veg' ? '🔴' : '🟢'}
        </span>
      </div>
      <p className="text-xs text-muted-foreground mb-2">{food.serving}</p>
      <div className="grid grid-cols-4 gap-1 text-xs">
        <div className="text-center">
          <div className="font-semibold text-primary">{food.protein}g</div>
          <div className="text-muted-foreground">Protein</div>
        </div>
        <div className="text-center">
          <div className="font-semibold text-accent">{food.carbs}g</div>
          <div className="text-muted-foreground">Carbs</div>
        </div>
        <div className="text-center">
          <div className="font-semibold text-secondary">{food.fat}g</div>
          <div className="text-muted-foreground">Fat</div>
        </div>
        <div className="text-center">
          <div className="font-semibold text-fitness-green">{food.calories}</div>
          <div className="text-muted-foreground">kcal</div>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
        <IndianRupee className="w-3 h-3" />
        <span>{food.costRange}</span>
      </div>
    </div>
  );

  if (!profileData || profileData.owner !== owner) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Loading nutrition data...</div>
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">No data found. Please complete the questionnaire first.</p>
          <Link to="/nutrition">
            <Button>Go Back</Button>
          </Link>
        </div>
      </div>
    );
  }

  const { calories, macros } = calculateNutrition(userData);
  const currentMealPlan = getPersonalizedDayPlan(userData.goal, getDietType())
    .filter(item => allergens.permits(item.foods));
  const filteredSwaps = proteinSwaps.filter(swap => allergens.permits(swap.item1, swap.item2));

  const handleDownloadPDF = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-background">
      <style>{`
        @media print {
          header, .fixed, button, nav, [role="tablist"] { display: none !important; }
          body { background: white !important; }
          .print\\:block { display: block !important; }
        }
      `}</style>
      <Header />

      <section className="py-12 px-6">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold mb-4 primary-gradient bg-clip-text text-transparent">
              Your Personalized Indian Nutrition Roadmap 🇮🇳
            </h1>
            <p className="text-muted-foreground text-lg mb-6">
              {planType === "workout" ? "Optimized for training and recovery with desi foods" : "Focused on muscle building through Indian nutrition"}
            </p>

            {/* Quick Stats */}
            <div className="flex flex-wrap justify-center gap-4 mb-6">
              <div className="bg-card border border-border rounded-lg p-4 min-w-[150px]">
                <div className="text-2xl font-bold text-primary">{calories}</div>
                <div className="text-sm text-muted-foreground">Daily Calories</div>
              </div>
              <div className="bg-card border border-border rounded-lg p-4 min-w-[150px]">
                <div className="text-2xl font-bold text-fitness-green">{macros.protein}g</div>
                <div className="text-sm text-muted-foreground">Protein</div>
              </div>
              <div className="bg-card border border-border rounded-lg p-4 min-w-[150px]">
                <div className="text-2xl font-bold text-accent">{macros.carbs}g</div>
                <div className="text-sm text-muted-foreground">Carbs</div>
              </div>
              <div className="bg-card border border-border rounded-lg p-4 min-w-[150px]">
                <div className="text-2xl font-bold text-secondary">{macros.fats}g</div>
                <div className="text-sm text-muted-foreground">Fats</div>
              </div>
            </div>

            <div className="w-full max-w-sm mx-auto h-56 mb-6" aria-label="Calories by macronutrient">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      { name: "Protein", value: macros.protein * 4, color: "#10b981" },
                      { name: "Carbs", value: macros.carbs * 4, color: "#3b82f6" },
                      { name: "Fats", value: macros.fats * 9, color: "#f59e0b" },
                    ]}
                    cx="50%"
                    cy="46%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
                    dataKey="value"
                    nameKey="name"
                  >
                    <Cell fill="#10b981" />
                    <Cell fill="#3b82f6" />
                    <Cell fill="#f59e0b" />
                  </Pie>
                  <Tooltip formatter={(value) => [`${Number(value).toLocaleString()} kcal`, "Calories"]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex justify-center gap-4 text-xs" aria-label="Macro chart legend">
                <span className="flex items-center gap-1 text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-500" />Protein</span>
                <span className="flex items-center gap-1 text-blue-400"><span className="w-2 h-2 rounded-full bg-blue-500" />Carbs</span>
                <span className="flex items-center gap-1 text-amber-400"><span className="w-2 h-2 rounded-full bg-amber-500" />Fats</span>
              </div>
            </div>

            <Button variant="outline" className="gap-2" onClick={handleDownloadPDF}>
              <Download className="w-4 h-4" />
              Download Plan (PDF)
            </Button>
          </div>

          {/* Sample Day Plan */}
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                📅 Sample {userData.goal === "bulk" || userData.goal === "lean-bulk" ? "Bulking" : "Cutting"} Day Plan
              </CardTitle>
              <CardDescription>
                {allergens.active ? "Sample meals after filtering" : userData.goal === "bulk" || userData.goal === "lean-bulk"
                  ? "~2800-3000 kcal • ~175-185g protein"
                  : "~1600-1900 kcal • ~130-150g protein"}
              </CardDescription>
              {allergens.active && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Foods that match your saved allergens are hidden. Check ingredient labels and preparation for your allergens.
                </p>
              )}
            </CardHeader>
            <CardContent>
              {currentMealPlan.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sample meals match your saved allergen preferences.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-2 px-3">Meal</th>
                        <th className="text-left py-2 px-3">Time</th>
                        <th className="text-left py-2 px-3">Foods</th>
                        <th className="text-left py-2 px-3">Protein</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentMealPlan.map((item, idx) => (
                        <tr key={idx} className="border-b border-border/50 hover:bg-card/50">
                          <td className="py-3 px-3 font-medium">{item.meal}</td>
                          <td className="py-3 px-3 text-muted-foreground">{item.time}</td>
                          <td className="py-3 px-3">{item.foods}</td>
                          <td className="py-3 px-3 text-primary font-semibold">{item.protein}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Content Based on Plan Type */}
          {planType === "workout" ? (
            <Tabs defaultValue="pre-workout" className="w-full">
              <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="pre-workout">Pre-Workout</TabsTrigger>
                <TabsTrigger value="post-workout">Post-Workout</TabsTrigger>
                <TabsTrigger value="rest-day">Rest Day</TabsTrigger>
                <TabsTrigger value="supplements">Supplements</TabsTrigger>
                <TabsTrigger value="swaps">Food Swaps</TabsTrigger>
              </TabsList>

              <TabsContent value="pre-workout" className="space-y-4 mt-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-primary" />
                      Pre-Workout Nutrition (60-90 min before)
                    </CardTitle>
                    <CardDescription>
                      40% Carbs • 30% Protein • 30% Fats
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {getFilteredFoods("pre-workout").slice(0, 9).map(food => (
                        <FoodCard key={food.id} food={food} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="post-workout" className="space-y-4 mt-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Utensils className="w-5 h-5 text-fitness-green" />
                      Post-Workout Nutrition (30-45 min after)
                    </CardTitle>
                    <CardDescription>
                      50% Protein • 40% Carbs • 10% Fats
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {getFilteredFoods("post-workout").slice(0, 9).map(food => (
                        <FoodCard key={food.id} food={food} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="rest-day" className="space-y-4 mt-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-accent" />
                      Rest Day Nutrition
                    </CardTitle>
                    <CardDescription>
                      ~{Math.round(calories * 0.85)} calories (15% reduction) • Maintain {macros.protein}g protein
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {getFilteredFoods("rest-day").slice(0, 9).map(food => (
                        <FoodCard key={food.id} food={food} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="supplements" className="space-y-4 mt-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Pill className="w-5 h-5 text-secondary" />
                      Hydration & Supplements
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2 flex items-center gap-2">
                        <Droplets className="w-4 h-4" />
                        Hydration Goals
                      </h4>
                      <p className="text-muted-foreground">3-4 liters per day • More on training days</p>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-2">Recommended Supplements</h4>
                      <ul className="space-y-2 text-muted-foreground">
                        {allergens.permits("whey soy pea protein") && (<li>• <strong>Whey/Plant Protein:</strong> 25-30g post-workout (₹40-100/serving)</li>)}
                        {allergens.permits("Creatine Monohydrate") && (<li>• <strong>Creatine Monohydrate:</strong> 5g daily (₹10-20/serving)</li>)}
                        {allergens.permits("Fish Oil/Omega-3") && (<li>• <strong>Fish Oil/Omega-3:</strong> 2-3g daily</li>)}
                        {allergens.permits("Multivitamin") && (<li>• <strong>Multivitamin:</strong> Once daily with meals</li>)}
                        {allergens.permits("Vitamin D3") && (<li>• <strong>Vitamin D3:</strong> 2000-4000 IU daily</li>)}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold mb-2">Desi Alternatives</h4>
                      <ul className="space-y-2 text-muted-foreground">
                        {allergens.permits("Sattu") && (<li>• <strong>Sattu:</strong> Natural pre-workout (₹6-15/serving)</li>)}
                        {allergens.permits("Coconut Water") && (<li>• <strong>Coconut Water:</strong> Post-workout hydration (₹20-50)</li>)}
                        {allergens.permits("Buttermilk (Chaas)") && (<li>• <strong>Buttermilk (Chaas):</strong> Rest day recovery (₹8-20)</li>)}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="swaps" className="space-y-4 mt-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ArrowRightLeft className="w-5 h-5 text-primary" />
                      Protein-Equivalent Food Swaps
                    </CardTitle>
                    <CardDescription>
                      Easily swap foods based on your diet preference or budget
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {filteredSwaps.map((swap, idx) => (
                        <div key={idx} className="flex items-center gap-4 p-3 bg-card/50 rounded-lg border border-border/50">
                          <div className="flex-1 text-sm font-medium">{swap.item1}</div>
                          <ArrowRightLeft className="w-4 h-4 text-muted-foreground" />
                          <div className="flex-1 text-sm font-medium">{swap.item2}</div>
                          <div className="text-xs text-muted-foreground bg-background px-2 py-1 rounded">
                            {swap.proteinDiff}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          ) : (
            // Non-Workout Plan
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Utensils className="w-5 h-5 text-primary" />
                    Morning (6-8 AM) 🌅
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground mb-4">Start with warm water + lemon for metabolism boost</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {getFilteredFoods("breakfast").slice(0, 6).map(food => (
                      <FoodCard key={food.id} food={food} />
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Utensils className="w-5 h-5 text-fitness-green" />
                    Lunch (12-2 PM) 🍛
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {getFilteredFoods("main-meal").slice(0, 6).map(food => (
                      <FoodCard key={food.id} food={food} />
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Utensils className="w-5 h-5 text-accent" />
                    Snacks (4-5 PM) 🥜
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {getFilteredFoods("snack").slice(0, 6).map(food => (
                      <FoodCard key={food.id} food={food} />
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Droplets className="w-5 h-5 text-primary" />
                    Hydration & Daily Tips
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h4 className="font-semibold mb-2">Water Intake</h4>
                    <p className="text-muted-foreground">Aim for 3-4 liters throughout the day</p>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">Key Principles</h4>
                    <ul className="space-y-2 text-muted-foreground">
                      <li>• Eat every 3-4 hours to maintain metabolism</li>
                      <li>• Never skip breakfast</li>
                      <li>• Keep dinner light and early</li>
                      <li>• Stay consistent with meal timing</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>

              {/* Food Swaps for Non-Workout */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ArrowRightLeft className="w-5 h-5 text-primary" />
                    Protein-Equivalent Swaps
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {filteredSwaps.slice(0, 5).map((swap, idx) => (
                      <div key={idx} className="flex items-center gap-4 p-3 bg-card/50 rounded-lg border border-border/50">
                        <div className="flex-1 text-sm font-medium">{swap.item1}</div>
                        <ArrowRightLeft className="w-4 h-4 text-muted-foreground" />
                        <div className="flex-1 text-sm font-medium">{swap.item2}</div>
                        <div className="text-xs text-muted-foreground bg-background px-2 py-1 rounded">
                          {swap.proteinDiff}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default NutritionRoadmap;
