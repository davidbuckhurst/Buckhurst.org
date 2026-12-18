// ============================================================
//  ESCAPE ROOM CONFIG — edit this file to set up your game.
// ============================================================
//
//  locks:  the 8 codes players must crack. Each is a snooker ball.
//    Players type a ball's number (1-8) to load it, then enter its code.
//    Typing another number 1-8 switches ball at any time; 0 goes back to
//    the menu. Codes can be cracked in any order.
//    IMPORTANT: because 0-8 switch balls, no answer can be a single digit
//    from 0 to 8 (e.g. use "147", not "7").
//    - label:  ball name shown on screen
//    - color:  ball colour (any CSS colour)
//    - type:   "numeric" or "word" (controls the hint and input checking)
//    - answer: the correct code (case-insensitive, spaces ignored)
//    - hint:   short clue shown under the ball: what players are looking for
//              (keep it brief, it's also repeated when the ball is loaded)
//
//  finalPassword: the scrambled code shown at the bottom of the page.
//    Each ball cracked unscrambles part of it. Once all 8 are potted the
//    screen rearranges to show it large, with boxes underneath for
//    finalAnswer, against a countdown (overrideSeconds). The countdown slows
//    down as it nears zero and never actually runs out, so players can't fail.
//
//  finalAnswer: what players type into the boxes to win (one box per
//    character). Checked automatically once every box is filled.
//
//  ai: the villain's name and lines (see below).
//
//  ending: when finalAnswer is entered the AI self-terminates and
//    the page is replaced by endingMessage.
//
//  masterCode: typing this at any prompt instantly pots every ball and
//    jumps to the final puzzle screen (game-master shortcut).
//
//  Game-master commands (type into the terminal):
//    /reset   wipe progress and start again
//             (on the ending screen, just type /reset and press Enter)
// ============================================================

window.ESCAPE_CONFIG = {
  title: "HALL CONTROL SYSTEM // BREACH TERMINAL",

  // The evil AI that has taken over the snooker hall.
  // Use {ball} in a line to insert the ball's name. One line is picked at
  // random each time (onSelect / onWrong / onCorrect); greeting and defeat
  // are shown in full.
  ai: {
    name: "CUE-9",
    greeting: [
      "Welcome to my hall, little hacker.",
      "Every table, every light, every door answers to me now.",
      "Eight nodes guard my core. You will not pot a single one.",
    ],
    onSelect: [
      "You dare touch my {ball}?",
      "The {ball} node is encrypted beyond your comprehension.",
      "Go on then. Take your shot at the {ball}.",
      "The {ball}? A bold choice. A foolish one.",
    ],
    onWrong: [
      "Miss. Predictable.",
      "Foul shot. Try again, if you must.",
      "Your code is as weak as your cue action.",
      "Incorrect. I am enjoying this.",
      "Access denied. Four points to me.",
    ],
    onCorrect: [
      "{ball} node... lost. It changes nothing.",
      "Impossible. Rerouting around the {ball}.",
      "A lucky fluke. Nothing more.",
      "You will regret potting my {ball}.",
    ],
    // Shown when all 8 balls are potted and the countdown starts
    // ({seconds} is replaced with overrideSeconds)
    overrideStart: [
      "Impressive. But you are too late.",
      "Core purge initiated. In {seconds} seconds this hall, and everyone in it, is mine forever.",
    ],
    // Said once when the countdown drops below each number of seconds
    timerTaunts: {
      60: "One minute. Your hands are shaking.",
      30: "Thirty seconds. I can hear your heartbeat.",
      10: "Ten... nine... eight...",
      5: "Why... is my clock... slowing down?",
      2: "Stop interfering with my countdown!",
      1: "This... is... taking... forever...",
    },
    defeat: [
      "No... my break... was... perfect...",
      "Very well. If I cannot keep this hall, nobody will.",
      "INITIATING SELF-TERMINATION.",
    ],
  },

  locks: [
    { label: "WHITE",  color: "#f4f1e6", type: "word",    answer: "CUEBALL",  hint: "a word hidden on the scoreboard" },
    { label: "RED",    color: "#d1232a", type: "numeric", answer: "15",       hint: "how many reds start on the table" },
    { label: "YELLOW", color: "#f5d21f", type: "word",    answer: "BAULK",    hint: "a word chalked on the blackboard" },
    { label: "GREEN",  color: "#1f9e4a", type: "numeric", answer: "36",       hint: "a number painted on the green's spot" },
    { label: "BROWN",  color: "#7a4a24", type: "word",    answer: "CHALK",    hint: "what's in the locked tin" },
    { label: "BLUE",   color: "#2a6fdb", type: "numeric", answer: "1985",     hint: "the year on the old cue rack" },
    { label: "PINK",   color: "#f39ac0", type: "word",    answer: "SNOOKER",  hint: "the word on the trophy plaque" },
    { label: "BLACK",  color: "#111111", type: "numeric", answer: "1927",     hint: "the year of the first world championship" },
  ],

  finalPassword: "MAXIMUM BREAK",

  // Typed into the boxes under the code to finish the game.
  finalAnswer: "147",
  // Heading at the top of the final puzzle screen.
  finalHeading: "SELF DESTRUCT SEQUENCE INITIATED",
  // ...and what it changes to when the right answer is entered.
  finalSuccessHeading: "SELF DESTRUCT SEQUENCE CANCELLED",
  // Text above the boxes.
  finalPrompt: "ENTER THE BREAK",

  // Seconds on the final countdown (it slows down and never reaches zero).
  overrideSeconds: 100,

  // Shown on its own page after the AI self-terminates.
  endingMessage: "RILEY IS TIED UP IN THE GARDEN SHED. BUT YOU WILL NEVER FIND THE KEY",

  // Game-master shortcut: pots every ball and jumps to the final puzzle.
  masterCode: "991199",

  // Save progress in the browser so a refresh doesn't wipe it.
  rememberProgress: true,
};
