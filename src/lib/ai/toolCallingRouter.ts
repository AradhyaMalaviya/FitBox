import { executeFitnessTool, type ToolCallExecution } from "./fitnessAgentTools";
import { exerciseFilters } from "./trainer";

export interface AgenticQueryResponse {
  hasToolCall: boolean;
  toolExecution?: ToolCallExecution;
  explanation: string;
}

const clarify = (explanation: string) => ({ hasToolCall: false, explanation });
const show = (toolExecution: ToolCallExecution, explanation: string) =>
  ({ hasToolCall: true, toolExecution, explanation });

export function routeAgenticQuery(
  input: string,
  callbacks?: Parameters<typeof executeFitnessTool>[2]
): AgenticQueryResponse | null {
  const q = input.toLowerCase().trim().replace(/[?!.]+$/, "").replace(/×/g,"x");
  // Only an explicit instruction can modify a workout.
  if (/^(?:please )?(?:do not|don['’]t|never) add\b/.test(q))
    return clarify("Nothing was added. Your workout is unchanged.");
  if (/^how (?:do|can) i add\b/.test(q))
    return clarify("Type “Add bench 3x10” or use Add Exercise in the workout tracker. I haven’t changed your workout.");
  const command = q.match(/^(?:(?:can|could|would) you )?(?:please )?add\s+(.+)$/);
  if (command) {
    const text = command[1].replace(/\s+and tell me (?:my )?warm[- ]?up sets$/, "");
    const pair = text.match(/\b(\d+)\s*x\s*(\d+)\b/);
    const sets = Number(pair?.[1] ?? text.match(/(\d+)\s*sets?\b/)?.[1] ?? 3);
    const reps = Number(pair?.[2] ?? text.match(/(\d+)\s*reps?\b/)?.[1] ?? 10);
    const load = text.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|kilos?|lbs?|pounds?)\b/);
    const targetWeightKg = !load ? 0 : /^(lb|pound)/.test(load[2]) ? Math.round(Number(load[1])*45.359237)/100 : Number(load[1]);
    if (sets < 1 || sets > 8 || reps < 1 || reps > 30 || !Number.isFinite(targetWeightKg) || /-\d/.test(text))
      return clarify("Use 1–8 sets, 1–30 reps and a non-negative weight. Nothing was added.");
    const exercise = text.replace(/\b\d+\s*x\s*\d+\b/g," ")
      .replace(/\b\d+\s*(sets?|reps?)\b/g," ")
      .replace(/\d+(?:\.\d+)?\s*(kg|kgs|kilos?|lbs?|pounds?)\b/g," ")
      .replace(/\b(to|into|in)\s+(my\s+)?(active\s+)?(workout|session)\b/g," ")
      .replace(/\b(of|for|at|with|please)\b|[, @]/g," ").replace(/\s+/g," ").trim();
    if (!exercise || /\band\b/.test(exercise)) return clarify("Please name one exercise at a time, for example “Add bench press 3x10”. Nothing was added.");
    const call = executeFitnessTool("add_to_workout", {
      exerciseNameOrId: exercise === "bench" ? "bench press" : exercise, sets, reps, targetWeightKg,
    }, callbacks);
    return call.result.success ? show(call, call.summary + (load ? "" : " Weight is unset."))
      : clarify(call.summary);
  }
  if (/\b(?:1\s*rm|one[- ]rep max|max lift)\b/.test(q)) {
    if (/\b(?:explain|what is (?:a |an )?1rm$|meaning|definition)\b/.test(q))
      return clarify("A one-rep max is the most weight you can lift once for an exercise. To estimate it, send your working weight and reps, such as “1RM 80kg x 6”.");
    const values = q.replace(/1\s*rm/g,"").match(/\d+(?:\.\d+)?/g);
    const weight = Number(q.match(/(\d+(?:\.\d+)?)\s*(?:kg|lb)/)?.[1] ?? values?.[0]);
    const reps = Number(q.match(/(\d+)\s*reps?\b/)?.[1] ?? values?.[1]);
    if (values?.length !== 2 || !weight || !Number.isFinite(weight) || /-\d/.test(q) || !Number.isInteger(reps) || reps < 1 || reps > 12)
      return clarify("What weight and how many reps did you lift? Try “1RM 80kg x 6” with 1–12 reps.");
    const call = executeFitnessTool("calculate_1rm",{weight,reps,unit:/lb|pound/.test(q)?"lbs":"kg"});
    return show(call, "Estimated maximum from " + reps + " reps at " + weight + " " + call.result.unit + ".");
  }
  if (/\b(macros?|macronutrients?)\b/.test(q) && !/\b(in|recipe|meal|food)\b/.test(q)) {
    const weightKg = Number(q.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilos?)/)?.[1]);
    const goal = q.includes("bulk") ? "bulking" : q.includes("cut") ? "cutting" : q.includes("maint") ? "maintenance" : undefined;
    if (!weightKg || !Number.isFinite(weightKg) || /-\d/.test(q) || !goal) return clarify("For a rough macro estimate, include your weight in kg and goal, for example “75 kg, cutting, calculate macros”.");
    const dietaryPreference = /\bvegan\b/.test(q) ? "vegan" : /\bnon[- ]?veg/.test(q) ? "non-vegetarian"
      : /\bveg/.test(q) ? "vegetarian" : "unspecified";
    const call = executeFitnessTool("calculate_macros",{weightKg,goal,dietaryPreference});
    return show(call, "Rough daily estimate based on " + weightKg + " kg and a " + goal + " goal. Activity and personal needs can change it.");
  }
  const food = q.match(/^(?:how much |how many |what is the )?(?:protein|nutrition|calories|nutritional value)\s+(?:in|for|of)\s+(.+)$/);
  if (food) {
    const items = food[1].split(/\s+(?:and|vs\.?|versus)\s+|,\s*/);
    if (items.length <= 5 && items.every(item => item.length > 1)) {
      const calls = items.map(item => {
        const portion = item.match(/^(\d+(?:\.\d+)?)\s*(?:g|grams?)\s+(?:of\s+)?(.+)$/);
        const foodQuery = portion?.[2] || item;
        const call = executeFitnessTool("get_food_nutrition", {foodQuery});
        if (portion && call.result.length) {
          const food = call.result[0];
          const grams = Number(portion[1]);
          const base = Number(food.serving.match(/^(\d+)\s*g$/i)?.[1]);
          if (!grams || !base || !Number.isFinite(grams) || food.name.toLowerCase() !== foodQuery) return null;
          const scale = (value: number) => Math.round(value * grams / base * 10) / 10;
          call.result = [{ ...food, serving: grams + " g", protein: scale(food.protein),
            fat: scale(food.fat), carbs: scale(food.carbs), calories: scale(food.calories) }];
        }
        return call;
      });
      if (calls.every((call): call is ToolCallExecution => !!call?.result.length)) {
        const call = calls[0];
        const matches = calls.map(c => c.result[0]);
        if (calls.length > 1 || matches[0].name.toLowerCase() === items[0]) call.result = matches;
        call.summary = "Amounts use each food’s listed serving size.";
        return show(call, call.result.map(f => f.name + " (" + f.serving + ") — " + f.protein + " g protein, " + f.calories + " kcal").join("\n"));
      }
    }
  }
  const filters = exerciseFilters(q);
  if (/\b(exercises?|find|search)\b/.test(q) && (filters.muscle || filters.equipment)
    && !/\b(?:how|why|pain|injury|avoid|except|warm|form|routine|plan|instead|without|not)\b/.test(q)) {
    const call = executeFitnessTool("search_exercises",filters);
    return call.result.length ? show(call,"Here are matching movements from the FitBox library.")
      : clarify("No exact matches. Try changing the equipment or difficulty.");
  }
  return null;
}
