const groups = {
  peanut: ['peanut', 'groundnut', 'moongfali', 'mungfali', 'singdana'],
  dairy: ['dairy', 'milk', 'whey', 'casein', 'paneer', 'curd', 'dahi', 'yogurt', 'yoghurt', 'cheese', 'ghee',
    'butter', 'buttermilk', 'chaas', 'lassi', 'khoya', 'mawa', 'cream', 'dal makhani', 'raita', 'kadhi', 'kheer'],
  soy: ['soy', 'soya', 'soybean', 'tofu', 'tempeh', 'edamame', 'miso'],
  egg: ['egg', 'anda', 'omelette', 'omelet', 'mayonnaise'],
  gluten: ['gluten', 'wheat', 'atta', 'maida', 'barley', 'rye', 'semolina', 'suji', 'sooji', 'rava',
    'roti', 'chapati', 'phulka', 'paratha', 'naan', 'bread', 'toast', 'dalia', 'puri', 'bhatura'],
  fish: ['fish', 'fish oil', 'rohu', 'salmon', 'tuna', 'sardine', 'mackerel', 'pomfret', 'hilsa', 'basa', 'tilapia', 'surmai'],
  shellfish: ['shellfish', 'crustacean', 'mollusc', 'shrimp', 'prawn', 'crab', 'lobster', 'oyster', 'mussel', 'clam', 'squid', 'scallop'],
  pea: ['pea', 'matar', 'green pea', 'pea protein'],
  sesame: ['sesame', 'til', 'tahini'],
  treeNuts: ['tree nut', 'almond', 'badam', 'cashew', 'kaju', 'walnut', 'akhrot', 'pistachio', 'pista',
    'hazelnut', 'pecan', 'macadamia', 'brazil nut'],
};

const broadAllergens = {
  nuts: ['nut', 'nuts', ...groups.peanut, ...groups.treeNuts],
  'tree nuts': groups.treeNuts,
  'seafood': [...groups.fish, ...groups.shellfish],
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const singular = (value: string) => value.replace(/s$/, '');

export function createAllergenFilter(allergies: unknown) {
  const selected = Array.isArray(allergies)
    ? allergies.filter((value): value is string => typeof value === 'string')
      .map(value => normalize(value).replace(/\s+allergy$/, '')).filter(Boolean)
    : [];
  const names = selected.flatMap(value => {
    if (value === 'nut') return broadAllergens.nuts;
    if (Object.prototype.hasOwnProperty.call(broadAllergens, value)) {
      return broadAllergens[value as keyof typeof broadAllergens];
    }
    const group = Object.entries(groups).find(([name, aliases]) =>
      name === singular(value) || aliases.some(alias => singular(alias) === singular(value)));
    return group ? group[1] : [value];
  });
  const patterns = [...new Set(names)].map(name => ({
    pattern: new RegExp(`\\b${singular(name)}(?:s|es)?\\b`),
    dairy: groups.dairy.includes(name),
  }));
  const permits = (...labels: (string | undefined)[]) => {
    const ingredients = normalize(labels.filter(Boolean).join(' '));
    const dairyIngredients = ingredients
      .replace(/\b(soy|soya|almond|cashew|coconut|oat|rice|pea|peanut) (?:milk|butter|cream|yogurt)\b/g, '$1');
    return !patterns.some(({ pattern, dairy }) => pattern.test(dairy ? dairyIngredients : ingredients));
  };
  return { active: patterns.length > 0, permits };
}
