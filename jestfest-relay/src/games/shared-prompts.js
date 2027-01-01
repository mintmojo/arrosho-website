// Prompts that BOTH Smart Mouth and Potholes can use. Write one here and it
// shows up in both games. Needs a server deploy.
//
// One per line:   ["the prompt", "deck"],     or   ["the prompt", "deck", 1],
//
//   deck   "lds", "family-friendly" or "unhinged"
//   1      kids are in this one. Potholes leaves it out while Unhinged is on.
//   ______ is a blank. With no blank, the answer just follows the prompt.
//
// Smart Mouth skips prompts with two blanks, since typing two answers is no fun.
// It uses the decks picked in Potholes that night, or only Family Friendly if
// Potholes hasn't been played yet.
//
// A good shared prompt works with a typed answer AND with a card like
// "A very confused Roomba." Good: "The worst gift to bring to a wedding."
// Bad: "What kittens would say if they could talk" (cards aren't things you say).
//
// After editing, `npm test` checks every line for mistakes.

export const SHARED = [
  // ["The worst gift to bring to a wedding.", "family-friendly"],
];

export const blanks = (text) => (text.match(/_{3,}/g) || []).length;
