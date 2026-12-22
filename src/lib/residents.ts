// What the town's residents say. Tone: funny and soft. People are bored, dramatic or sleepy, never cross with the
// reviewer, and kinder after a miss. No line mentions failing, passing rates or letting anyone down.
import { STRUCTURES, townLight, type Answered, type Light, type Repeat, type Result, type StructureId } from './town.ts';

export type Resident = { name: string; role: string; dark: readonly string[]; lit: readonly string[] };

export const RESIDENTS: Record<StructureId, Resident> = {
  bridge: { name: 'Mika', role: 'Grade 10', dark: [
    'My quiz is tomorrow. So far I have reviewed the candle.',
    'I drew a light bulb and held it up. It is not very bright.',
    'The candle and I are on chapter two. The candle is a slow reader.',
  ], lit: [
    'I can read my notes now. Who wrote these? Oh. Me.',
    'My notes are visible. Some of them are drawings of the cat.',
    'The bridge is straight, and so is my handwriting. Almost.',
  ] },
  dam: { name: 'Mang Ernesto', role: 'shop owner', dark: [
    'The ice cream is melting. I am being very brave and eating it.',
    'I told the freezer a bedtime story. It is resting.',
    'Today’s special is ice cream soup. Bring a straw.',
  ], lit: [
    'The freezer lives! I regret nothing about the ice cream.',
    'The fan is back. I have missed its opinions.',
    'The ice cream is solid again. We do not speak of the soup.',
  ] },
  gate: { name: 'Aling Rosa', role: 'rice farmer', dark: [
    'The carabao found the last puddle and will not share.',
    'The rice is thirsty. I read it a poem about rain.',
    'The frogs have called a meeting. I was not invited.',
  ], lit: [
    'The water is back. The carabao is pretending to have arranged it.',
    'The rice looks taller. I may be standing in the mud.',
    'The frogs are singing again. Nobody asked, but thank you.',
  ] },
  wall: { name: 'Paolo', role: 'nursing student', dark: [
    'I practiced bandaging on a pillow. It is now a mummy.',
    'I took a pulse in the dark. It was the table.',
    'I am studying the skeleton chart. The cat is sitting on the ribs.',
  ], lit: [
    'I can see my notes. That was a knee, not an elbow.',
    'The pillow has made a full recovery.',
    'I found my stethoscope. It was around my neck.',
  ] },
  site: { name: 'Lia', role: 'Grade 6', dark: [
    'I told Teacher the dark ate my homework. She asked for its name.',
    'The crane is asleep. I said goodnight, to be polite.',
    'I counted the stars for homework. I got lots.',
  ], lit: [
    'My homework came back from the dark. It says sorry.',
    'The crane waved at me. It was probably the wind.',
    'I can see my homework. It was upside down.',
  ] },
  school: { name: 'Ma’am Celia', role: 'teacher', dark: [
    'I drew the moon on the board. It is our best lamp so far.',
    'Night class is now a story circle. The chicken has a question.',
    'I graded a paper by candle. It was the lunch menu.',
  ], lit: [
    'The lights are on. The chicken has taken a front seat.',
    'You may all put down your light bulb drawings. They were lovely.',
    'I can read the lunch menu now. I gave it a nine.',
  ] },
  inn: { name: 'Tita Luz', role: 'innkeeper', dark: [
    'I am calling it a candlelight dinner. The guests are impressed.',
    'I folded the towels into swans in the dark. They are potatoes.',
    'They asked for a sea view. I gave them a sea sound.',
  ], lit: [
    'The sea view is back. It was there the whole time.',
    'The towel potatoes are swans again.',
    'A guest asked for the candles again. I pretended to dust.',
  ] },
  road: { name: 'Mang Dodong', role: 'jeepney driver', dark: [
    'I parked. The jeepney needed a nap, and so did I.',
    'The radio and I know all the songs now.',
    'A firefly offered to guide me. It went to a mango tree.',
  ], lit: [
    'I can see every curve. Hello, curve.',
    'The jeepney is humming. The engine is off.',
    'The firefly wants its old job back. We shook hands.',
  ] },
  cross: { name: 'Kuya Nilo', role: 'traffic enforcer', dark: [
    'The signal is off, so I am directing two ducks. They are very polite.',
    'I waved at a car for a minute. It was a bush.',
    'My whistle and I are having a quiet evening.',
  ], lit: [
    'Green, yellow, red. I have missed all three of them.',
    'The ducks used the crossing. I nearly cried.',
    'The signal is back. I waved at it, out of habit.',
  ] },
};

/** Said to the reviewer, the town's engineer, straight after an answer: thanks when it is right, news when it is not. */
export const AFTER: Record<Result, readonly string[]> = {
  miss: [
    'No rush, Engineer. The cat is enjoying the candle.',
    'Engineer, the steps are just below. I will hold the candle.',
    'It is all right, Engineer. Sit with us. There is ice cream soup.',
    'Engineer, we have plenty of candle. See you tomorrow.',
    'Engineer, the cat blinked at you slowly. That means it likes you.',
    'Thank you for looking, Engineer. We will keep a chair for you.',
  ],
  right: [
    'Thank you, Engineer. The chicken is dancing. We did not teach it that.',
    'Thank you, Engineer. Someone clapped. Then everyone did.',
    'Thank you, Engineer. The cat has moved to the lamp. High praise.',
    'We all saw that, Engineer. Even the carabao looked up. Thank you.',
    'Thank you, Engineer. I can see my soup now. It has carrots.',
    'Thank you, Engineer. I am telling everyone, starting with the ducks.',
    'Engineer, we saved you the good chair. Thank you.',
    'Thank you, Engineer. I waved at the light. It did not wave back.',
  ],
  guess: [
    'Engineer, the bulb is blinking at me, but we are friends now.',
    'Engineer, the cat opened one eye. That is a maybe.',
    'The bulb is thinking about it, Engineer. We are being patient.',
    'Thank you, Engineer. Lucky days are welcome here too.',
  ],
};

/** Who speaks on Today: the structure with the most repeats due, then the most missed today. With every light on,
 *  they take turns by the day. */
export function speaker<S extends Light>(structures: S[], day: number): S {
  const [first] = [...structures].sort((a, b) => b.due - a.due || (a.due ? 0 : b.missed - a.missed));
  return first.power < 1 ? first : structures[day % structures.length];
}

const SHORT: Record<StructureId, string> = {
  bridge: 'bridge', school: 'school', inn: 'inn', site: 'building site', road: 'highway', cross: 'crossing', dam: 'dam', gate: 'irrigation gate', wall: 'retaining wall',
};

/** One line for the set summary, worked out from the town before and after the set. `wasDue` is true for a repeat
 *  set. Null when no problem in the set belongs to a structure. */
export function setLine(set: Repeat[], wasDue: boolean, repeats: Repeat[], answers: Answered[], homes: Record<StructureId, number>): string | null {
  const ids = new Set(set.map((q) => q.id));
  const now = townLight(repeats, answers), then = townLight([...repeats, ...(wasDue ? set : [])], answers.filter((a) => !ids.has(a.id)));
  const touched = STRUCTURES.filter((s) => set.some((q) => (s.topics as readonly string[]).includes(q.topic))).map((s) => s.id);
  if (!touched.length) return null;
  const count = (list: StructureId[]) => list.reduce((n, id) => n + homes[id], 0);
  const fixed = touched.filter((id) => now[id].power === 1 && then[id].power < 1);
  if (fixed.length) {
    const n = count(fixed), who = fixed.length === 1 ? `The ${SHORT[fixed[0]]} holds` : fixed.length === 2 ? `The ${SHORT[fixed[0]]} and the ${SHORT[fixed[1]]} hold` : `${fixed.length} structures hold`;
    return `${who}, and ${n} ${n === 1 ? 'home has' : 'homes have'} light again.`;
  }
  const dim = touched.filter((id) => now[id].power < 1).sort((a, b) => now[b].power - then[b].power - (now[a].power - then[a].power))[0];
  if (!dim) { const n = count(touched); return `${touched.length === 1 ? `The ${SHORT[touched[0]]} holds` : 'Everything holds'}, and ${n === 1 ? '1 home is' : `${n} homes are`} still lit.`; }
  const { due, power } = now[dim], name = `The ${SHORT[dim]}`;
  if (due) return `${name} is ${power > then[dim].power ? 'brighter' : 'resting'}. ${due} ${due === 1 ? 'repeat there is' : 'repeats there are'} still waiting.`;
  return `${name} is resting. Its ${homes[dim] === 1 ? 'home has' : `${homes[dim]} homes have`} candles until tomorrow.`;
}
