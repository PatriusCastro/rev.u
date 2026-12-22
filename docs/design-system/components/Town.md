# Town

A small 3D town at the top of Today. Each of nine structures stands for a group of topics. When repeats are due it cracks and its homes and street lamps go dim. Answering them brings the light back.

## Anatomy

1. **Picture**: 45% of the screen height, between 240 and 440px, with "3D" and "2D plan" on the left, "Hide the town" on the right, and zoom buttons in the bottom right corner.
2. **Markers**: one 44px button for each structure. Amber with the number due, white with a clock when problems missed today come back tomorrow, or white with a check when nothing is due. The name shows on hover and focus.
3. **Panel**: opens over the bottom of the picture for a structure with nothing due. Name, accuracy, and one secondary button to practice its weakest topic.
4. **Footer**: the full count, the stop number and time, and one primary button, "Start repeats" or "Continue repeats". With nothing due, the same two lines as the plain card and no button.

## On a problem

The structure's name and a few words on what the topic looks after there sit above the resident, such as "Seaside inn, Its timber posts and joists". The words are in `WORK` in `src/lib/town.ts`, one for each topic. A repeat set finishes one structure before the next, starting with the one with the most due.

## After an answer

The structure's resident slides in from the left with the result in a speech bubble, then one line to "Engineer": thanks when it is right, news when it is not. The bubble is green, red or amber, always with the icon and the words. It pushes nothing away and never closes by itself. Under reduced motion it appears without sliding.

After a miss, a guess or "Show me how", the solution comes next and the map below it. After a sure right answer the map comes first. What comes first is scrolled into view above the docked button.

The problem screen shows the same town, 200px high and zoomed to the problem's structure. The light and cracks change there, with a marker for right, guessed or missed and one line of words. The words stay when the picture cannot be drawn. It never appears in a mock exam, when the town is hidden, or for a topic a user wrote.

## Residents

Each structure has one named resident. Their lines live in `src/lib/residents.ts`, at least three for the dark and three for the light, plus a few for a miss, a right answer and a guess. Those last ones always say "Engineer".

- One resident speaks on Today: from the structure with the most repeats due, then the most missed today. With every light on they take turns by the day.
- The same resident stands beside each problem from their structure, and speaks the result after the answer.
- A 64px portrait sits beside the line. In the dark there is a candle and two eyes watching; in the light, a lamp and a cat asleep.
- Small groups fan themselves, hold up a drawing of a light bulb or yawn. When their structure is fixed they dance for 3 seconds. Under reduced motion they stand still.
- The device remembers the last line of each kind, so none shows twice in a row.
- Tone: funny and soft. Residents are bored, dramatic or sleepy, never cross with the reviewer, and kinder after a miss. No line mentions failing, passing rates or letting anyone down.
- Never in a mock exam, and never when the town is hidden.

The set summary adds one line worked out from the saved answers, such as "The dam holds, and 4 homes have light again."

## Notes

When a day's repeats are all answered, the oldest note not shown yet appears under the town and stays for the rest of the day. With no note, the footer says "Every light is on. Nothing is due until tomorrow.", or that the last lights come on tomorrow. Notes are added in the Supabase dashboard only (see the project README).

## Rules

- The light comes from saved answers only. Never show a state the notebook would not agree with.
- State is never shown by light alone: the marker's number, check and label say it too.
- Every answer counts: practice, repeats, and a mock exam once it is finished. A guess counts on neither side.
- A problem missed today keeps its share of the light off until tomorrow. Say when it comes back, never that it was failed.
- Missed days only leave lights dim. Nothing collapses, counts down or is lost.
- Tapping a structure with repeats due starts only those repeats.
- A sideways drag turns the town, a pinch or the zoom buttons zoom it, and a vertical swipe scrolls the page. Arrow keys, plus and minus do the same from a keyboard.
- If WebGL 2 is missing, fails or is lost, show the [RepeatsCard](RepeatsCard.md). The town never blocks reviewing.
- "Hide the town" is remembered in a cookie, so the server sends the right card.
- Motion limits are in the [design system](../README.md#motion).

## You provide

For each structure: its name, repeats due, problems answered right and missed today, answers and right answers, and its weakest topic. Also the share of all problems seen, which adds floors to the building site.
