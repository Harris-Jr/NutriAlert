import type { Highlight, IngredientExplanation, NutritionPanel } from '@nutrialert/shared';

/**
 * Front-of-pack style thresholds per 100 g / 100 ml.
 * These follow widely used "high" levels (e.g. UK FSA traffic-light guidance)
 * and should be replaced by any thresholds adopted in Zambian standards
 * once the content team confirms them.
 */
export const HIGH_PER_100 = {
  solid: { sugarG: 22.5, fatG: 17.5, saturatedFatG: 5, sodiumMg: 600 },
  liquid: { sugarG: 11.25, fatG: 8.75, saturatedFatG: 2.5, sodiumMg: 300 },
};

const ADDED_SUGAR_WORDS = [
  'sugar', 'sucrose', 'glucose', 'glucose syrup', 'fructose', 'dextrose', 'maltose', 'corn syrup',
  'high fructose corn syrup', 'invert sugar', 'honey', 'molasses', 'treacle', 'maltodextrin', 'cane sugar', 'brown sugar',
];

export function salToSodiumMg(saltG: number) {
  return Math.round(saltG * 393.4);
}

export function kjToKcal(kj: number) {
  return Math.round(kj / 4.184);
}

export function buildHighlights(
  nutrition: NutritionPanel | null,
  ingredients: IngredientExplanation[],
  allergens: string[],
): Highlight[] {
  const out: Highlight[] = [];
  const isLiquid = !!nutrition?.per && /ml|l\b/i.test(nutrition.per);
  const per100 = nutrition?.per ? /100/.test(nutrition.per) : false;
  const t = isLiquid ? HIGH_PER_100.liquid : HIGH_PER_100.solid;

  const addedSugars = ingredients.filter(
    (i) => i.flags.includes('added_sugar') || ADDED_SUGAR_WORDS.some((w) => i.raw.toLowerCase().includes(w)),
  );
  if (addedSugars.length) {
    out.push({
      key: 'added_sugar',
      level: per100 && nutrition?.sugarG != null && nutrition.sugarG >= t.sugarG ? 'notice' : 'info',
      message:
        `Contains added sugar (${addedSugars.map((i) => i.name).slice(0, 3).join(', ')}).` +
        (per100 && nutrition?.sugarG != null ? ` Total sugars: ${nutrition.sugarG} g per ${nutrition.per}.` : '') +
        ' WHO advises keeping free sugars low.',
    });
  }
  if (per100 && nutrition?.sodiumMg != null && nutrition.sodiumMg >= t.sodiumMg) {
    out.push({ key: 'sodium', level: 'notice', message: `High in sodium (salt): ${nutrition.sodiumMg} mg per ${nutrition.per}.` });
  }
  if (per100 && nutrition?.saturatedFatG != null && nutrition.saturatedFatG >= t.saturatedFatG) {
    out.push({ key: 'saturated_fat', level: 'notice', message: `High in saturated fat: ${nutrition.saturatedFatG} g per ${nutrition.per}.` });
  }
  if (allergens.length) {
    out.push({ key: 'allergen', level: 'notice', message: `Allergens listed: ${allergens.join(', ')}.` });
  }
  const additives = ingredients.filter((i) => ['ADDITIVE', 'PRESERVATIVE', 'COLOUR', 'SWEETENER'].includes(i.kind ?? '') || i.eNumber);
  if (additives.length) {
    out.push({
      key: 'additive',
      level: 'info',
      message: `${additives.length} additive${additives.length > 1 ? 's' : ''} listed. Approved additives are permitted within set limits; tap each to learn what it does.`,
    });
  }
  return out;
}
