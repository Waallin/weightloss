import OpenAI from "openai";

// AI-analys av en måltid, från foto eller från text ("Describe").
// Samma prompt och samma JSON för båda, så att resultatkortet kan återanvändas.
// Den här filen importerar bara "openai" så att den kan köras direkt med node i test/jämförelser.

export const FOOD_MODEL = "gpt-5-mini";
export const FOOD_REASONING_EFFORT = "low" as const;

export type FoodReasoningEffort = "minimal" | "low" | "medium" | "high";

export type FoodAnalysis = {
  isFood: boolean;
  name: string | null;
  description: string | null;
  estimatedGrams: number | null;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  points: number | null;
  confidence: number;
};

export type FoodImage = {
  base64: string;
  mimeType: string;
};

export type FoodInput =
  | { kind: "photo"; image: FoodImage; correction?: string }
  | { kind: "text"; text: string; correction?: string };

export const DESCRIBE_MAX_LENGTH = 300;
export const CORRECTION_MAX_LENGTH = 200;

const quote = (s: string) => s.replace(/"/g, "'").trim();

const PHOTO_INTRO = `Analyze the food in this image for Kudoo, a weight-loss app that uses a simple points system instead of calorie counting.`;

const textIntro = (text: string) => `The user of Kudoo, a weight-loss app that uses a simple points system instead of calorie counting, described what they ate in words:

"${quote(text)}"

Analyze that meal. Use the amounts the user gives (e.g. "2 eggs", "a large latte", "half a pizza"). When no amount is given, assume one normal adult serving as eaten in the UK. Include likely butter, oil, milk, sugar and sauces that normally come with the dish. If several foods are listed, treat them as one meal.`;

const RULES = `Return ONLY valid JSON in this exact format:

{
  "isFood": true,
  "name": "Chicken bowl",
  "description": "Looks like chicken, rice, and some greens",
  "estimatedGrams": 420,
  "calories": 610,
  "protein": 48,
  "carbs": 67,
  "fat": 17,
  "fiber": 6,
  "points": 8,
  "confidence": 0.86
}

KUDOO POINT PHILOSOPHY:

Kudoo should encourage filling, nutritious foods and make healthy eating feel easy.

General rules:

- Foods with negligible calories should be 0 points.
- Most non-starchy vegetables should be 0 points.
  Examples: cucumber, lettuce, tomato, broccoli, spinach, peppers, mushrooms, zucchini.

- Black coffee, plain tea, water and zero-calorie drinks should be 0 points.

- Fruit should generally be 1 point per normal portion.
  Examples: apple, banana, orange, berries, pear.

- Eggs should generally be around 1 point per normal serving.

- Lean, filling, protein-rich foods should receive relatively low points compared with their calories.
  Examples: chicken breast, turkey, white fish, low-fat Greek yogurt, cottage cheese.

- High-fiber and filling foods should receive a favorable score.
  Examples: potatoes, beans, oats, whole grains and legumes.

- Foods that are calorie-dense and less filling should receive more points.
  Examples: chocolate, candy, pastries, chips, creamy sauces, oils and fried food.

- Protein bars are typically around 3 points depending on size and nutrition.

- A normal serving of popcorn is typically around 4 points depending on preparation.

- Chocolate is typically around 5 points for a normal small serving.

IMPORTANT:
Points are NOT a direct calorie conversion.

Two foods with the same calories may have different points.

Foods high in protein, fiber, volume and satiety should generally get fewer points.

Foods high in added sugar, saturated fat, oil or calorie density should generally get more points.

When analyzing a complete meal:
- Identify every meaningful component internally for nutrition and points.
- Estimate the portion size.
- Include likely oils, sauces, dressings and toppings in the nutrition estimate.
- Calculate one points value for the ENTIRE meal.
- Do not assign points separately and return multiple foods.
- Round points to the nearest whole number.
- Minimum points is 0.
- Never return negative points.

Keep the food name short, casual, and approximate.
Name the meal, not every ingredient. Prefer everyday labels like "Chicken bowl", "Pasta", or "Burger".
Do not list cooking methods, sauces, toppings, or sides in the name.

The description should be one loose, everyday guess. Not a spec sheet.
Do not list every ingredient, sauce, or topping. It is fine to be a little vague.

confidence must be a number between 0 and 1 representing how confident you are in the identification and portion estimate.`;

const PHOTO_NOT_FOOD = `If the image does not contain food, return exactly:`;
const TEXT_NOT_FOOD = `If the text does not describe something the user ate or drank (for example a greeting, a question, or random letters), return exactly:`;

const NOT_FOOD_JSON = `{
  "isFood": false,
  "name": null,
  "description": null,
  "estimatedGrams": null,
  "calories": null,
  "protein": null,
  "carbs": null,
  "fat": null,
  "fiber": null,
  "points": null,
  "confidence": 0
}

Do not include markdown.
Do not include explanations outside the JSON.
Return JSON only.`;

const correctionPrompt = (input: FoodInput) => {
  if (!input.correction) return "";
  if (input.kind === "photo") {
    return `

USER CORRECTION:
The user looked at this photo and says: "${quote(input.correction)}"
Trust the user over what you see. Use their description to identify the food, sauces, toppings and portion, then estimate the nutrition and points again for the whole visible meal.
Use the user's description for the name if it names the food. The description should acknowledge what the user said in a casual way.
The photo contains food, so isFood must be true.`;
  }
  return `

USER CORRECTION:
After seeing your first estimate the user added: "${quote(input.correction)}"
Trust the user. Combine it with the original description and estimate the nutrition and points again for the whole meal.
The description should acknowledge what the user said in a casual way.`;
};

export const buildFoodPrompt = (input: FoodInput): string => {
  const intro = input.kind === "photo" ? PHOTO_INTRO : textIntro(input.text);
  const notFood = input.kind === "photo" ? PHOTO_NOT_FOOD : TEXT_NOT_FOOD;
  return `${intro}\n\n${RULES}\n\n${notFood}\n\n${NOT_FOOD_JSON}${correctionPrompt(input)}`;
};

/** Plockar ut JSON-objektet även om modellen skulle lägga text runt det. */
export const parseFoodJson = (raw: string): FoodAnalysis => {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no_json");
  return JSON.parse(raw.slice(start, end + 1));
};

export const analyzeFood = async (
  apiKey: string,
  input: FoodInput,
  options: { model?: string; effort?: FoodReasoningEffort } = {},
): Promise<FoodAnalysis> => {
  const client = new OpenAI({ apiKey, dangerouslyAllowBrowser: true });
  const content: any[] = [{ type: "input_text", text: buildFoodPrompt(input) }];
  if (input.kind === "photo") {
    content.push({
      type: "input_image",
      image_url: `data:${input.image.mimeType ?? "image/jpeg"};base64,${input.image.base64}`,
      detail: "auto",
    });
  }

  const response = await client.responses.create({
    model: options.model ?? FOOD_MODEL,
    reasoning: { effort: options.effort ?? FOOD_REASONING_EFFORT },
    input: [{ role: "user", content }],
  });

  return parseFoodJson(response.output_text);
};
