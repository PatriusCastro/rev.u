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

The structure's resident slides in at the top, over everything else in the app, on one neutral card: the result as its title, then one line to "Engineer", thanks when it is right and "It is all right" when it is not. Only the title and its icon are green, red or amber. From a tablet up the card is wide and low, over the header. The resident's question before the problem is hidden while the reply is open, and comes back when it closes. The page below stays usable, so "Next problem" is still one tap away. It never closes by itself: the close button, Escape, or the first tap or scroll on the page closes it. The result stays in the page as one small line. Under reduced motion it appears without sliding.

After a miss, a guess or "Show me how", the solution comes next and the map below it. After a miss or "Show me how" the whole solution is open; after a right answer it opens one step at a time. After a sure right answer the map comes first. The page lines up under the reply so nothing is half hidden, starting as high as still shows the first step, or the map, above the docked button. The guess box is gone by then.

The problem screen shows the same town, 200px high and zoomed to the problem's structure. The light and cracks change there, with a marker for right, guessed or missed and one line of words. The words stay when the picture cannot be drawn. It never appears in a mock exam, when the town is hidden, or for a topic a user wrote.

## Residents

Each structure has one named resident. Their lines for Today live in `src/lib/residents.ts`, at least three for the dark and three for the light.

- One resident speaks on Today: from the structure with the most repeats due, then the most missed today. With every light on they take turns by the day.
- The same resident stands beside each problem from their structure and says why it matters there. After the answer they reply about the same thing, to "Engineer". Each problem has its own story in `src/lib/stories.ts`: what it is about, the line before, the line after a right answer and the line after a miss. A test refuses a problem without one.
- A story never holds a number, a hint or the method, and never changes the problem. The problem and its solution hold those.
- Each problem is set in the town too: its opening names the resident or the place. It must still make sense alone, because mock exams and the notebook show it with no resident. A scene never adds a number or a condition, and never changes what the code asks for: a school has its own importance factor, so other frames are only studied by the class.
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

## Full screen

- The button at the top right of the map opens it over the whole page. The same place holds "Exit", and Escape leaves too.
- An upright phone starts closer and higher, so the town fills the screen. Laptops show every structure's name.
- One finger turns the town and moves it up and down, and the mouse wheel zooms, because there is no page behind to scroll.
- Tapping a structure works as it does in the card. "Hide the town" is only in the card.
- The town and its white pins look the same in light and dark mode. The panels on it follow the theme.
