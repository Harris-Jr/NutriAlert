import { lessons } from '../src/quiz/lessons.js';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type IngredientKind } from '../src/generated/prisma/client.js';
import { DEFAULT_LANGUAGES, UI_STRINGS_EN } from '@nutrialert/shared';
import { readFileSync } from 'node:fs';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const now = new Date();

async function main() {
  /* Languages */
  for (const [order, l] of DEFAULT_LANGUAGES.entries()) {
    await prisma.language.upsert({ where: { code: l.code }, create: { ...l, order }, update: {} });
  }

  /* Admin */
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@nutrialert.local').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 12 || password === 'ChangeMe!2026') {
    throw new Error('Set a unique SEED_ADMIN_PASSWORD of at least 12 characters.');
  }
  const admin = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      name: 'Administrator',
      role: 'ADMIN',
      emailVerifiedAt: now,
      passwordHash: await bcrypt.hash(password, 12),
      consentAt: now,
    },
    update: {},
  });
  const v = { status: 'VERIFIED' as const, translatedById: admin.id, verifiedById: admin.id, verifiedAt: now };

  /* Interface text (English base) */
  await prisma.uiString.createMany({
    data: Object.entries(UI_STRINGS_EN).map(([key, value]) => ({ key, languageCode: 'en', value, ...v })),
    skipDuplicates: true,
  });

  const sources = [
    [
      'foodAct',
      'Food Safety Act, 2019 (Zambia)',
      'LEGISLATION',
      'National Assembly of Zambia',
      'https://pbo.parliament.gov.zm/sites/default/files/documents/acts/The%20Food%20Safety%20%20Act%20No.%207%2C%202019.pdf',
    ],
    [
      'fiveKeys',
      'WHO Five Keys to Safer Food',
      'GUIDELINE',
      'World Health Organization',
      'https://www.who.int/docs/default-source/food-safety/five-keys-to-safer-food-poster/5keys-en.pdf',
    ],
    [
      'healthyDiet',
      'WHO Healthy Diet Fact Sheet',
      'GUIDELINE',
      'World Health Organization',
      'https://www.who.int/news-room/fact-sheets/detail/healthy-diet',
    ],
    [
      'fct',
      'Zambian Food Composition Table (PLACEHOLDER — replace with official values)',
      'FOOD_COMPOSITION_TABLE',
      null,
      null,
    ],
  ] as const;
  const S: Record<string, string> = {};
  for (const [key, title, type, publisher, url] of sources) {
    const row = await prisma.source.upsert({
      where: { title },
      create: { title, type, publisher, url, year: key === 'foodAct' ? 2019 : null },
      update: {},
    });
    if (url && !row.url) await prisma.source.update({ where: { id: row.id }, data: { url } });
    S[key] = row.id;
  }
  const preview = process.env.NODE_ENV !== 'production' && process.env.SEED_PREVIEW === 'true';
  const publication = preview ? ('PUBLISHED' as const) : ('IN_REVIEW' as const);
  const pending = { languageCode: 'en', status: 'PENDING_REVIEW' as const };
  /* Categories */
  const categories = [
    ['food-groups', 'nutrition', 'Food groups & nutrients', 'What each food group does for your body.'],
    ['balanced-meals', 'restaurant', 'Balanced meals', 'Building healthy plates with Zambian foods.'],
    ['portion-sizes', 'resize', 'Portion sizes', 'How much is a serving?'],
    ['food-safety', 'shield-checkmark', 'Food safety & hygiene', 'Preventing foodborne illness at home.'],
    ['storage', 'snow', 'Safe storage', 'Keeping food safe for longer.'],
    ['reading-labels', 'pricetag', 'Reading food labels', 'Ingredients, date marks and nutrition panels.'],
    ['myths', 'help-circle', 'Myths & misleading claims', 'Common misconceptions, explained.'],
  ] as const;
  const cat: Record<string, string> = {};
  for (const [order, [slug, icon, name, description]] of categories.entries()) {
    const c = await prisma.category.upsert({
      where: { slug },
      create: { slug, icon, order, translations: { create: { languageCode: 'en', name, description, ...v } } },
      update: {},
    });
    cat[slug] = c.id;
  }

  // Stable keys avoid replacing changes made by editors or duplicating questions.
  for (const lesson of lessons) {
    const { category, title, body, summary, section, source, checks } = lesson;
    const slug = 'na-guide-' + category;
    const categoryId = cat[category],
      sourceId = S[source];
    await prisma.article.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        categoryId,
        status: publication,
        publishedAt: preview ? now : null,
        createdById: admin.id,
        readMinutes: 1,
        translations: { create: { ...pending, title, summary, body } },
        sources: { create: { sourceId, section } },
      },
    });
    for (const [i, [prompt, options, answer, explanation]] of checks.entries()) {
      const id = 'na-check-' + category + '-' + i;
      await prisma.question.upsert({
        where: { id },
        update: {},
        create: {
          id,
          categoryId,
          type: options.length === 2 ? 'TRUE_FALSE' : 'MULTIPLE_CHOICE',
          difficulty: i === 0 ? 'EASY' : i === 1 ? 'MEDIUM' : 'HARD',
          status: publication,
          sourceId,
          sourceSection: section,
          translations: { create: { ...pending, prompt, explanation } },
          options: {
            create: options.map((text, order) => ({
              order,
              isCorrect: order === answer,
              translations: { create: { languageCode: 'en', text } },
            })),
          },
        },
      });
    }
  }
  if (preview) {
    /* Food table — APPROXIMATE PLACEHOLDER values per 100 g (cooked / as eaten). */
    const foods: [
      string,
      string[],
      string,
      number,
      number,
      number,
      number,
      number,
      { label: string; grams: number }[],
    ][] = [
      // name, aliases, group, kcal, protein, carbs, fat, defaultPortionG, units
      [
        'Nshima',
        ['nsima', 'maize porridge', 'ubwali', 'sadza'],
        'Cereals',
        118,
        2.5,
        25.5,
        0.6,
        300,
        [
          { label: '1 small lump', grams: 100 },
          { label: '1 plate serving', grams: 300 },
        ],
      ],
      [
        'Rice, boiled',
        ['rice', 'white rice'],
        'Cereals',
        130,
        2.7,
        28,
        0.3,
        180,
        [{ label: '1 cup', grams: 160 }],
      ],
      [
        'Sweet potato, boiled',
        ['sweet potato', 'kandolo'],
        'Roots & tubers',
        86,
        1.6,
        20,
        0.1,
        150,
        [{ label: '1 medium', grams: 150 }],
      ],
      ['Cassava, boiled', ['cassava', 'tute', 'kalundwe'], 'Roots & tubers', 125, 1.0, 30, 0.3, 150, []],
      [
        'Bread, white',
        ['bread', 'white bread'],
        'Cereals',
        265,
        9,
        49,
        3.2,
        60,
        [{ label: '1 slice', grams: 30 }],
      ],
      [
        'Beans, boiled',
        ['beans', 'kidney beans', 'cilemba'],
        'Legumes',
        127,
        8.7,
        22.8,
        0.5,
        150,
        [{ label: '1 serving spoon', grams: 60 }],
      ],
      [
        'Groundnuts, roasted',
        ['groundnuts', 'peanuts', 'nshawa'],
        'Legumes & nuts',
        585,
        24,
        21,
        50,
        30,
        [{ label: '1 handful', grams: 30 }],
      ],
      [
        'Kapenta, dried, cooked in tomato and onion',
        ['kapenta', 'dried kapenta', 'matemba'],
        'Fish',
        210,
        25,
        4,
        10,
        60,
        [{ label: '1 serving spoon', grams: 40 }],
      ],
      [
        'Bream (fish), fried',
        ['bream', 'tilapia', 'fried fish', 'mbuna'],
        'Fish',
        220,
        26,
        0,
        12,
        120,
        [{ label: '1 small fish', grams: 120 }],
      ],
      [
        'Chicken, stewed',
        ['chicken', 'village chicken', 'nkoko'],
        'Meat & poultry',
        210,
        25,
        1,
        12,
        120,
        [{ label: '1 piece', grams: 90 }],
      ],
      ['Beef, stewed', ['beef', 'meat', 'nyama'], 'Meat & poultry', 220, 26, 1, 12, 100, []],
      [
        'Egg, boiled',
        ['egg', 'eggs', 'boiled egg'],
        'Eggs',
        155,
        13,
        1.1,
        11,
        50,
        [{ label: '1 egg', grams: 50 }],
      ],
      [
        'Rape leaves, cooked',
        ['rape', 'rape greens', 'kale'],
        'Vegetables',
        40,
        2.5,
        4,
        1.5,
        80,
        [{ label: '1 serving spoon', grams: 50 }],
      ],
      ['Pumpkin leaves (chibwabwa), cooked', ['chibwabwa', 'pumpkin leaves'], 'Vegetables', 35, 3, 3, 1.2, 80, []],
      [
        'Ifisashi (greens in groundnut sauce)',
        ['ifisashi', 'greens with groundnuts'],
        'Vegetables',
        120,
        5,
        6,
        8,
        100,
        [],
      ],
      ['Banana', ['banana', 'bananas'], 'Fruit', 89, 1.1, 23, 0.3, 120, [{ label: '1 medium', grams: 120 }]],
      ['Mango', ['mango', 'mangoes'], 'Fruit', 60, 0.8, 15, 0.4, 200, [{ label: '1 medium', grams: 200 }]],
      [
        'Maheu (sweetened maize drink)',
        ['maheu', 'munkoyo'],
        'Drinks',
        70,
        1,
        15,
        0.5,
        250,
        [{ label: '1 cup (250 ml)', grams: 250 }],
      ],
      [
        'Vegetable cooking oil',
        ['cooking oil', 'oil'],
        'Fats & oils',
        884,
        0,
        0,
        100,
        10,
        [{ label: '1 tablespoon', grams: 14 }],
      ],
      ['Sugar', ['white sugar', 'brown sugar'], 'Sugars', 400, 0, 100, 0, 8, [{ label: '1 teaspoon', grams: 4 }]],
    ];
    if ((await prisma.food.count()) === 0) {
      for (const [name, aliases, group, kcal, p, c, f, portion, units] of foods) {
        await prisma.food.create({
          data: {
            group,
            kcalPer100g: kcal,
            proteinG: p,
            carbsG: c,
            fatG: f,
            defaultPortionG: portion,
            portionUnits: units,
            sourceId: S.fct,
            names: { create: { languageCode: 'en', name, aliases, ...v } },
          },
        });
      }
    }

    /* Curated ingredient explanations */
    const ingredients: [
      string,
      string | null,
      IngredientKind,
      boolean,
      string[],
      string[],
      string,
      string,
      string,
    ][] = [
      // key, E-number, kind, allergen, flags, synonyms, name, purpose, relevance
      [
        'sugar',
        null,
        'SWEETENER',
        false,
        ['added_sugar'],
        ['cane sugar', 'brown sugar', 'sucrose', 'white sugar'],
        'Sugar',
        'Adds sweetness and helps preserve some foods.',
        'Adds energy (kcal) without other nutrients. WHO recommends limiting free sugars to less than 10% of daily energy.',
      ],
      [
        'glucose syrup',
        null,
        'SWEETENER',
        false,
        ['added_sugar'],
        ['glucose', 'glucose-fructose syrup', 'corn syrup', 'dextrose'],
        'Glucose syrup',
        'A liquid sweetener used in sweets, drinks and baked goods.',
        'A form of added sugar.',
      ],
      [
        'salt',
        null,
        'BASE',
        false,
        ['sodium'],
        ['iodised salt', 'sodium chloride', 'table salt'],
        'Salt',
        'Adds flavour and helps preserve food.',
        'The main source of sodium. Too much raises blood pressure; WHO advises adults to eat less than 5 g of salt a day.',
      ],
      [
        'monosodium glutamate',
        'E621',
        'ADDITIVE',
        false,
        ['sodium'],
        ['msg', 'flavour enhancer'],
        'Monosodium glutamate (MSG)',
        'A flavour enhancer that gives a savoury taste.',
        'Approved for use in food. It contains sodium.',
      ],
      [
        'sodium benzoate',
        'E211',
        'PRESERVATIVE',
        false,
        ['sodium'],
        ['benzoate'],
        'Sodium benzoate',
        'Stops yeasts and moulds growing in acidic foods and drinks.',
        'A permitted preservative used within set limits.',
      ],
      [
        'tartrazine',
        'E102',
        'COLOUR',
        false,
        [],
        ['yellow 5'],
        'Tartrazine',
        'Gives food and drinks a yellow colour.',
        'A permitted colour. A small number of people are sensitive to it.',
      ],
      [
        'citric acid',
        'E330',
        'ADDITIVE',
        false,
        [],
        [],
        'Citric acid',
        'Adds a sharp taste and controls acidity.',
        'Found naturally in citrus fruit. Considered safe.',
      ],
      [
        'palm oil',
        null,
        'BASE',
        false,
        ['saturated_fat'],
        ['palm olein', 'vegetable fat (palm)'],
        'Palm oil',
        'A cooking fat used in many processed foods.',
        'Higher in saturated fat than most vegetable oils.',
      ],
      [
        'milk',
        null,
        'ALLERGEN',
        true,
        [],
        ['milk powder', 'skimmed milk', 'whey', 'lactose', 'milk solids'],
        'Milk',
        'Used for taste, texture and nutrition.',
        'One of the common food allergens. Lactose may affect people who are lactose intolerant.',
      ],
      [
        'wheat flour',
        null,
        'BASE',
        true,
        [],
        ['wheat', 'flour', 'gluten'],
        'Wheat flour',
        'The main ingredient in bread, biscuits and pasta.',
        'Contains gluten — not suitable for people with coeliac disease.',
      ],
      [
        'soy lecithin',
        'E322',
        'ADDITIVE',
        true,
        [],
        ['soya lecithin', 'lecithin', 'emulsifier (soy lecithin)'],
        'Soy lecithin',
        'An emulsifier that helps oil and water mix.',
        'Made from soya, a common allergen.',
      ],
      [
        'peanuts',
        null,
        'ALLERGEN',
        true,
        [],
        ['groundnuts', 'peanut'],
        'Peanuts (groundnuts)',
        'Used for flavour and protein.',
        'A common and sometimes severe food allergen.',
      ],
      [
        'egg',
        null,
        'ALLERGEN',
        true,
        [],
        ['eggs', 'egg powder', 'whole egg'],
        'Egg',
        'Used for binding and texture.',
        'One of the common food allergens.',
      ],
      [
        'aspartame',
        'E951',
        'SWEETENER',
        false,
        [],
        [],
        'Aspartame',
        'A low-calorie sweetener.',
        'Contains a source of phenylalanine — important for people with phenylketonuria (PKU).',
      ],
      [
        'water',
        null,
        'BASE',
        false,
        [],
        ['carbonated water'],
        'Water',
        'The base of most drinks.',
        'No nutritional concern.',
      ],
    ];
    for (const [key, eNumber, kind, isAllergen, flags, synonyms, name, purpose, relevance] of ingredients) {
      await prisma.ingredient.upsert({
        where: { key },
        create: {
          key,
          eNumber,
          kind,
          isAllergen,
          flags,
          synonyms,
          translations: { create: { languageCode: 'en', name, purpose, relevance, status: 'DRAFT' } },
        },
        update: {},
      });
    }
  }
  const tip = 'na-tip-raw-fish';
  await prisma.alert.upsert({
    where: { id: tip },
    update: {},
    create: {
      id: tip,
      kind: 'EDUCATIONAL',
      severity: 'INFO',
      status: publication,
      sourceName: 'WHO · Five Keys to Safer Food, key 2',
      sourceId: S.fiveKeys,
      sourceUrl: sources[1][4],
      issuedAt: now,
      publishedAt: preview ? now : null,
      createdById: admin.id,
      translations: {
        create: {
          ...pending,
          title: 'Use a clean plate for cooked fish',
          body: 'Keep a separate serving dish ready. Juices left on a plate that held raw fish can contaminate the cooked fish.',
        },
      },
    },
  });
  await seedFacts({ preview, publication, createdById: admin.id });
  console.log(`Seed complete. Admin: ${email}`);
}

/**
 * "Did you know?" and "Myth Buster" cards from prisma/seed-data/facts.json:
 * the client's evidence bank plus entries researched for launch. Cards are only
 * created, never overwritten, so reviewer edits survive a re-seed. To add more,
 * append to the JSON file (or create them in the admin) and run the seed again.
 */
interface SeedSource { title: string; type: 'GUIDELINE' | 'REFERENCE' | 'LEGISLATION' | 'STANDARD'; publisher?: string; year?: number; url?: string }
interface SeedFact {
  slug: string; kind: 'DID_YOU_KNOW' | 'MYTH_BUSTER'; verdict: string | null; context: string | null; topic: string | null;
  audience: string | null; refCode: string | null; origin: string; reviewNote: string; title: string; body: string;
  detail: string | null; sources: string[]; section?: string | null;
}
async function seedFacts(opts: { preview: boolean; publication: 'PUBLISHED' | 'IN_REVIEW'; createdById: string }) {
  const data = JSON.parse(readFileSync(new URL('./seed-data/facts.json', import.meta.url), 'utf8')) as {
    sources: Record<string, SeedSource>;
    facts: SeedFact[];
  };
  const sourceIds: Record<string, string> = {};
  for (const [key, s] of Object.entries(data.sources)) {
    const row = await prisma.source.upsert({
      where: { title: s.title },
      create: { title: s.title, type: s.type, publisher: s.publisher ?? null, year: s.year ?? null, url: s.url ?? null },
      update: {},
    });
    sourceIds[key] = row.id;
  }
  const existing = new Set((await prisma.fact.findMany({ select: { slug: true } })).map((f) => f.slug));
  let created = 0;
  for (const f of data.facts) {
    if (existing.has(f.slug)) continue;
    await prisma.fact.create({
      data: {
        slug: f.slug,
        kind: f.kind,
        verdict: f.verdict as never,
        context: f.context,
        topic: f.topic,
        audience: f.audience,
        refCode: f.refCode,
        origin: f.origin,
        reviewNote: f.reviewNote,
        status: opts.publication,
        publishedAt: opts.preview ? now : null,
        createdById: opts.createdById,
        sources: { create: f.sources.map((key) => ({ sourceId: sourceIds[key], section: f.section ?? null })) },
        // Text arrives unreviewed. A reviewer verifies it in the admin before it is published for real.
        translations: { create: { languageCode: 'en', title: f.title, body: f.body, detail: f.detail, status: 'PENDING_REVIEW' } },
      },
    });
    created++;
  }
  console.log(`Facts: ${created} new, ${data.facts.length - created} already present.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
