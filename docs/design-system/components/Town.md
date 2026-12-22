# Town

A small 3D town at the top of Today. Each of nine structures stands for a group of topics. When repeats are due it cracks and its homes and street lamps go dim. Answering them brings the light back.

## Anatomy

1. **Picture**: 45% of the screen height, between 240 and 440px, with "3D" and "2D plan" on the left, "Hide the town" on the right, and zoom buttons in the bottom right corner.
2. **Markers**: one 44px button for each structure. Amber with the number due, white with a clock when problems missed today come back tomorrow, or white with a check when nothing is due. The name shows on hover and focus.
3. **Panel**: opens over the bottom of the picture for a structure with nothing due. Name, accuracy, and one secondary button to practise its weakest topic.
4. **Footer**: the full count, the stop number and time, and one primary button, "Start repeats" or "Continue repeats". With nothing due, the same two lines as the plain card and no button.

## After an answer

The problem screen shows the same town under the feedback, 200px high and zoomed to the problem's structure. The light and cracks change there, with a marker for right, guessed or missed and one line of words. The words stay when the picture cannot be drawn. It never appears in a mock exam, when the town is hidden, or for a topic a user wrote.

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
