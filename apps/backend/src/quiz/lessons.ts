// Original teaching examples adapted from the cited sources. IDs are stable on repeat seeds.
type Check = [string, string[], number, string];
interface Lesson {
  category: string;
  title: string;
  summary: string;
  body: string;
  source: 'healthyDiet' | 'fiveKeys' | 'foodAct';
  section: string;
  checks: Check[];
}
export const lessons: Lesson[] = [
  {
    category: 'balanced-meals',
    source: 'healthyDiet',
    section: 'Dietary diversity',
    title: 'What goes with nshima?',
    summary: 'Use foods from the market to build a more varied meal.',
    body: '## Start with what you have\n\nIf lunch is nshima and beans, try adding cooked pumpkin leaves or tomatoes. Each ingredient brings different nutrients. Beans are pulses, and dark leafy vegetables add variety beyond the staple.\n\n## At the market\n\nPick one seasonal vegetable you can afford. Think of another colour or food group to add at your next meal. A single meal does not need to contain everything.',
    checks: [
      [
        'Which addition brings a vegetable to nshima and beans?',
        ['More nshima', 'Pumpkin leaves', 'Rice'],
        1,
        'Pumpkin leaves add a leafy vegetable to the grain and pulse.',
      ],
      [
        'Every meal must contain exactly the same foods.',
        ['True', 'False'],
        1,
        'Different combinations can contribute to a varied diet.',
      ],
      [
        'Which lunch includes a grain, a pulse and a vegetable?',
        ['Maize nshima, beans and rape', 'Rice and maize nshima', 'Beans and lentils'],
        0,
        'Maize is a grain, beans are pulses and rape is a leafy vegetable.',
      ],
    ],
  },
  {
    category: 'food-groups',
    source: 'healthyDiet',
    section: 'Carbohydrates',
    title: 'Grains, pulses and fruit',
    summary: 'Compare familiar foods by the groups they belong to.',
    body: '## Sorting a shopping basket\n\nMillet and unprocessed maize are whole grains. Dried peas and beans are pulses. These foods, alongside vegetables and fruit, can supply carbohydrates and fibre.\n\n## A drink or a fruit?\n\nJuicing changes the food. Even unsweetened juice contributes free sugars. Try a whole mango with drinking water instead of a large glass of juice.',
    checks: [
      [
        'Which of these is a pulse?',
        ['Millet', 'Beans', 'Mango'],
        1,
        'Beans and dried peas belong to the pulse group.',
      ],
      [
        'Unsweetened juice can contain free sugars.',
        ['True', 'False'],
        0,
        'The sugars in fruit juice count as free sugars even without added sugar.',
      ],
      [
        'Which pair consists of whole grains?',
        ['Beans and peas', 'Millet and unprocessed maize', 'Mango and tomato'],
        1,
        'Both are grains that retain their whole grain components.',
      ],
    ],
  },
  {
    category: 'portion-sizes',
    source: 'healthyDiet',
    section: 'Carbohydrates and fruit and vegetable intake',
    title: 'Think about the whole day',
    summary: 'Distinguish a daily goal from a serving at one meal.',
    body: 'WHO gives a daily fruit and vegetable target of at least 400 g for people older than ten. Younger children have different targets.\n\n## Try the arithmetic\n\nAn adult who eats 100 g of fruit at breakfast, 150 g of vegetables at lunch and another 150 g at supper reaches 400 g. These are example weights. A camera cannot weigh the food on a plate.',
    checks: [
      [
        'For an adult, the 400 g fruit and vegetable goal applies to what period?',
        ['One day', 'One meal', 'One week'],
        0,
        'It is a daily total that can be spread across meals.',
      ],
      [
        'A photo gives an exact weight for a serving.',
        ['True', 'False'],
        1,
        'A photograph can suggest a portion but does not measure its weight.',
      ],
      [
        'An adult has eaten 250 g of fruit and vegetables today. How much more would reach 400 g?',
        ['50 g', '100 g', '150 g'],
        2,
        'Subtract 250 from 400 to get 150 g.',
      ],
    ],
  },
  {
    category: 'food-safety',
    source: 'fiveKeys',
    section: 'Keys 1, 2, 3 and 5',
    title: 'Prepare fish and salad separately',
    summary: 'Prevent raw fish juices from reaching food that will be eaten uncooked.',
    body: '## Before cooking\n\nClean your hands and work surface. Rinse vegetables with safe water. Keep the fish and its juices away from salad ingredients. Use separate knives and boards for raw fish and ready-to-eat foods.\n\n## When serving\n\nCook the fish thoroughly and move it to a clean plate. A dish used to hold raw fish can carry germs back to a cooked meal.',
    checks: [
      [
        'Where should cooked fish go?',
        ['The unwashed raw fish tray', 'A clean serving plate', 'The raw fish board'],
        1,
        'A clean plate prevents contact with raw juices.',
      ],
      [
        'A knife used on raw fish can go straight into salad preparation.',
        ['True', 'False'],
        1,
        'Raw juices can transfer to food that will not be cooked.',
      ],
      [
        'What should you use to rinse tomatoes for salad?',
        ['Safe water', 'Raw fish marinade', 'Untreated water of unknown quality'],
        0,
        'Water used on raw produce must be safe.',
      ],
    ],
  },
  {
    category: 'storage',
    source: 'fiveKeys',
    section: 'Key 4, temperature control',
    title: 'Save leftovers safely',
    summary: 'Plan when to serve and chill cooked beans.',
    body: '## After cooking\n\nServe the beans soon or keep them hotter than 60 °C until serving. Refrigerate leftovers promptly, ideally below 5 °C. WHO gives two hours as the upper limit for leaving cooked food at room temperature. Do not wait for that limit before chilling.\n\n## The next meal\n\nCold storage slows many germs but does not stop all growth. Avoid prolonged storage and reheat leftovers thoroughly.',
    checks: [
      [
        'What is the WHO upper limit for cooked food left at room temperature?',
        ['Two hours', 'Six hours', 'Overnight'],
        0,
        'Chill promptly. Two hours is a limit, not a recommended wait.',
      ],
      [
        'Refrigeration stops every germ from growing.',
        ['True', 'False'],
        1,
        'Some germs can still grow in the cold.',
      ],
      [
        'Which pair matches WHO guidance for refrigeration and hot holding?',
        ['Below 5 °C and above 60 °C', 'Below 18 °C and above 30 °C', 'Below 25 °C and above 40 °C'],
        0,
        'Cold storage and hot holding both help control growth.',
      ],
    ],
  },
  {
    category: 'reading-labels',
    source: 'foodAct',
    section: 'Part III, sections 8 and 10',
    title: 'Does the claim match the food?',
    summary: 'Compare a product claim with the details on the packet.',
    body: '## A shopping example\n\nA packet suggests a drink contains only mango, but the ingredient list also names other fruits. Compare the exact wording and the ingredients before buying. A picture alone does not establish what is inside.\n\n## The legal principle\n\nSection 10 of Zambia’s Food Safety Act covers misleading food descriptions, including claims about composition or safety. Section 8 addresses whether the article matches what the purchaser required. An app scan cannot decide that a seller broke the law.',
    checks: [
      [
        'Which section deals directly with misleading food labels?',
        ['Section 7', 'Section 10', 'Section 9'],
        1,
        'Section 10 covers deceptive presentation of food.',
      ],
      [
        'A fruit picture by itself proves that a drink contains only that fruit.',
        ['True', 'False'],
        1,
        'Check the wording and ingredients together.',
      ],
      [
        'A buyer requests one kind of food but receives a different substance. Which section is especially relevant?',
        ['Section 8', 'Section 9', 'Section 7(3)'],
        0,
        'Section 8 addresses the nature, substance and quality requested by a purchaser.',
      ],
    ],
  },
  {
    category: 'myths',
    source: 'foodAct',
    section: 'Part III, sections 7, 9 and 10',
    title: 'Can a sealed pack settle every concern?',
    summary: 'Understand how food safety duties extend beyond packaging.',
    body: '## Follow the journey\n\nA sealed packet tells you little about how food was handled before sealing. Section 9 addresses unhygienic conditions at several stages, including preparation and transport. Section 7 addresses unsafe food and protection of food quality during storage and transport.\n\n## Beyond the packet\n\nSection 10 also applies to advertising. A claim about safety deserves scrutiny whether you see it in a shop or in an advert. Keep the packaging and batch details if you need to raise a concern.',
    checks: [
      [
        'Which section addresses unhygienic transport of food?',
        ['Section 9', 'Section 8', 'Section 10'],
        0,
        'Section 9 covers handling conditions, including transport.',
      ],
      [
        'Section 10 applies only to words printed on a food packet.',
        ['True', 'False'],
        1,
        'Food advertising and sales are also within its scope.',
      ],
      [
        'Which duty is described in section 7(3)?',
        ['Set retail prices', 'Protect food quality during storage and transport', 'Choose an advertising slogan'],
        1,
        'Section 7(3) addresses how food is stored and transported.',
      ],
    ],
  },
];
