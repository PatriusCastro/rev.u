// The town on Today: which topics each structure stands for, and how much light it has. Pure, so it is unit tested.

export const STRUCTURES = [
  { id: 'bridge', name: 'Steel bridge', subject: 'struct', topics: ['structural/analysis', 'structural/steel'] },
  { id: 'school', name: 'School', subject: 'struct', topics: ['structural/design-construction', 'structural/prestressed', 'structural/seismic'] },
  { id: 'inn', name: 'Seaside inn', subject: 'struct', topics: ['structural/statics-mechanics', 'structural/timber'] },
  { id: 'site', name: 'Building site', subject: 'math', topics: ['structural/construction-management', 'algebra/word-problems', 'calculus/applications'] },
  { id: 'road', name: 'Highway curve', subject: 'math', topics: ['transportation/highway-design', 'geometry/plane-solid-analytic', 'differential-equations/basics', 'trigonometry/sine-cosine-law'] },
  { id: 'cross', name: 'Crossing', subject: 'math', topics: ['transportation/traffic', 'probability/counting-and-probability', 'surveying/measurements', 'surveying/traverse-areas', 'trigonometry/angles-of-elevation'] },
  { id: 'dam', name: 'Gravity dam', subject: 'hgeo', topics: ['hydraulics/dams-hydrology', 'hydraulics/hydrodynamics'] },
  { id: 'gate', name: 'Irrigation gate', subject: 'hgeo', topics: ['hydraulics/hydrostatics', 'hydraulics/fluid-flow'] },
  { id: 'wall', name: 'Retaining wall', subject: 'hgeo', topics: ['geotechnical/foundations', 'geotechnical/slopes-piles', 'geotechnical/soil-properties', 'geotechnical/classification'] },
] as const;

export type StructureId = (typeof STRUCTURES)[number]['id'];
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

/** What answering `problem` would do to its structure, for each result. Null when its topic has no structure. */
export function outcomes(problem: Repeat, repeats: Repeat[], answers: Answered[]) {
  const s = STRUCTURES.find(({ topics }) => (topics as readonly string[]).includes(problem.topic));
  if (!s) return null;
  const rest = repeats.filter((r) => r.id !== problem.id); // any answer moves a due repeat to a later day
  const after = (result: Result) => townLight(rest, [...answers, { ...problem, result }])[s.id];
  return { id: s.id, name: s.name, before: townLight(repeats, answers), after: { right: after('right'), guess: after('guess'), miss: after('miss') } };
}
