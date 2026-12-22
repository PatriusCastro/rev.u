// The town on Today: which topics each structure stands for, and how much light it has. Pure, so it is unit tested.

export const STRUCTURES = [
  { id: 'bridge', name: 'Steel bridge', subject: 'struct', topics: ['structural/analysis', 'structural/steel'] },
  { id: 'school', name: 'School', subject: 'struct', topics: ['structural/design-construction', 'structural/prestressed', 'structural/seismic'] },
  { id: 'inn', name: 'Seaside inn', subject: 'struct', topics: ['structural/statics-mechanics', 'structural/timber'] },
  { id: 'site', name: 'Building site', subject: 'math', topics: ['structural/construction-management', 'algebra/word-problems', 'calculus/applications', 'geometry/plane-solid-analytic', 'trigonometry/angles-of-elevation'] },
  { id: 'road', name: 'Highway curve', subject: 'math', topics: ['transportation/highway-design', 'surveying/measurements', 'surveying/traverse-areas', 'trigonometry/sine-cosine-law'] },
  { id: 'cross', name: 'Crossing', subject: 'math', topics: ['transportation/traffic', 'probability/counting-and-probability', 'differential-equations/basics'] },
  { id: 'dam', name: 'Gravity dam', subject: 'hgeo', topics: ['hydraulics/dams-hydrology', 'hydraulics/hydrodynamics'] },
  { id: 'gate', name: 'Irrigation gate', subject: 'hgeo', topics: ['hydraulics/hydrostatics', 'hydraulics/fluid-flow'] },
  { id: 'wall', name: 'Retaining wall', subject: 'hgeo', topics: ['geotechnical/foundations', 'geotechnical/slopes-piles', 'geotechnical/soil-properties', 'geotechnical/classification'] },
] as const;

export type StructureId = (typeof STRUCTURES)[number]['id'];

/** What each topic looks after at its structure. Shown with the problem, so it says why the problem is there. */
export const WORK: Record<(typeof STRUCTURES)[number]['topics'][number], string> = {
  'structural/analysis': 'Its beams, trusses and moving loads',
  'structural/steel': 'Its steel members, bolts and welds',
  'structural/design-construction': 'Its beams, slabs and columns',
  'structural/prestressed': 'Its long prestressed beams',
  'structural/seismic': 'Keeping it standing in an earthquake',
  'structural/statics-mechanics': 'How its parts carry load',
  'structural/timber': 'Its timber posts and joists',
  'structural/construction-management': 'Its schedule, costs and materials',
  'algebra/word-problems': 'The everyday math of a job',
  'calculus/applications': 'Best sizes and changing rates',
  'geometry/plane-solid-analytic': 'Shapes, areas and volumes',
  'trigonometry/angles-of-elevation': 'Heights you cannot climb',
  'transportation/highway-design': 'Its curves, grades and stopping distance',
  'surveying/measurements': 'Measuring the route',
  'surveying/traverse-areas': 'Mapping the land beside it',
  'trigonometry/sine-cosine-law': 'Distances you cannot walk',
  'transportation/traffic': 'Its traffic, signals and pavement',
  'probability/counting-and-probability': 'Counts and chances',
  'differential-equations/basics': 'Growth and change over time',
  'hydraulics/dams-hydrology': 'The dam, the rain and the wells',
  'hydraulics/hydrodynamics': 'The force of moving water',
  'hydraulics/hydrostatics': 'The pressure of still water',
  'hydraulics/fluid-flow': 'Water through pipes and canals',
  'geotechnical/foundations': 'What the ground can hold',
  'geotechnical/slopes-piles': 'Its slopes and piles',
  'geotechnical/soil-properties': 'The soil behind it',
  'geotechnical/classification': 'Sorting and packing its soil',
};
export type Light = { due: number; fixed: number; missed: number; power: number };
export type Repeat = { id: string; topic: string };
export type Result = 'right' | 'guess' | 'miss';
export type Answered = Repeat & { result: Result };

/** The light in each structure: problems answered right today, over those plus the ones missed today and the repeats
 *  still due. A miss comes back tomorrow, so it keeps its share of the light off until then. A guess counts on
 *  neither side. `answers` are today's, oldest first: each problem counts once, by its latest answer.
 *  Topics that users wrote have no structure, so they light nothing. */
export function townLight(repeats: Repeat[], answers: Answered[]): Record<StructureId, Light> {
  const latest = [...new Map(answers.map((a) => [a.id, a])).values()];
  return Object.fromEntries(STRUCTURES.map(({ id, topics }) => {
    const mine = (x: Repeat) => (topics as readonly string[]).includes(x.topic);
    const due = repeats.filter(mine).length;
    const [fixed, missed] = ['right', 'miss'].map((r) => latest.filter((a) => mine(a) && a.result === r).length);
    return [id, { due, fixed, missed, power: due + missed === 0 ? 1 : fixed / (due + missed + fixed) }];
  })) as Record<StructureId, Light>;
}

/** A repeat set told as a walk through the town: one structure at a time, the one with the most due first, which is
 *  also whose resident speaks on Today. Inside a structure the order is kept. Topics users wrote come last. */
export function inTownOrder(due: Repeat[]): Repeat[] {
  const groups: Repeat[][] = STRUCTURES.map((s) => due.filter((r) => (s.topics as readonly string[]).includes(r.topic)));
  return [...groups.sort((a, b) => b.length - a.length).flat(), ...due.filter((r) => !(r.topic in WORK))];
}

/** What answering `problem` would do to its structure, for each result. Null when its topic has no structure. */
export function outcomes(problem: Repeat, repeats: Repeat[], answers: Answered[]) {
  const s = STRUCTURES.find(({ topics }) => (topics as readonly string[]).includes(problem.topic));
  if (!s) return null;
  const rest = repeats.filter((r) => r.id !== problem.id); // any answer moves a due repeat to a later day
  const after = (result: Result) => townLight(rest, [...answers, { ...problem, result }])[s.id];
  return { id: s.id, name: s.name, work: WORK[problem.topic as keyof typeof WORK], before: townLight(repeats, answers), after: { right: after('right'), guess: after('guess'), miss: after('miss') } };
}
