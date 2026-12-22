/** Safeguard texts required by the concept (section 5). English is the
 * fallback; translated versions live in UI strings so they can be verified. */
export const DISCLAIMERS = {
  foodEstimate:
    'This is an estimate, not a measurement. A photo cannot show exact ingredients, cooking oil, recipe or portion weight. Adjust the portion below to improve it. This is not a substitute for advice from a dietitian or health worker.',
  labelScan:
    'Explanations are educational. An ingredient being present does not by itself make a product unsafe. If you have an allergy or a medical condition, always read the full label and ask a health professional.',
  aiUnreviewed:
    'This explanation was generated automatically and has not yet been reviewed by a nutrition professional.',
  general:
    'NutriAlert provides education, not diagnosis or treatment. It does not prescribe diets or claim that any food causes or cures disease.',
} as const;
