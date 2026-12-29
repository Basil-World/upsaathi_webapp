// The movement activities, from the hardware team's game "Move with Penguin"
// That game's notes say a paediatric occupational therapist (OT) should still confirm the levels.

export type Category = "strength" | "coordination" | "hands" | "balance" | "calming" | "mouth" | "self-care";
type Measure = "seconds" | "count";

export type Move = {
  id: string; // stored with each result: don't rename
  littleOnly?: boolean; // for ages 3 to 7
  category: Category;
  icon: string;
  color: string;
  title: string;
  summary: string;
  why: string;
  needs: { item: string; swap?: string; kind: "home" | "needed" | "optional" }[]; // "home": every home has it
  setup: string[];
  steps: { text: string; icon: string }[];
  measure: Measure;
  unit: string;
  levels: { amount: number; text: string; measure?: Measure }[];
  checks: string[];
  lines: { intro: string; introBig: string; doneRight: string; tryAgain: string; easierTip: string };
  easier: string;
  harder: string;
  safety: string[];
};

export const CATEGORIES: { id: Category; name: string; icon: string; color: string }[] = [
  { id: "strength", name: "Strength", icon: "💪", color: "#F9DDE3" },
  { id: "coordination", name: "Coordination", icon: "🤸", color: "#D6EAEC" },
  { id: "hands", name: "Hands", icon: "✋", color: "#EBDDF3" },
  { id: "balance", name: "Balance", icon: "🧘", color: "#DDE9FB" },
  { id: "calming", name: "Calming", icon: "😌", color: "#DDE3FA" },
  { id: "mouth", name: "Mouth and breath", icon: "💨", color: "#DBEEF8" },
  { id: "self-care", name: "Self-care", icon: "👕", color: "#FBE8D3" },
];

export const WHEN_TO_STOP = [
  "Your child says something hurts, or cries in pain.",
  "A joint looks like it bends too far, or pain lasts after a rest.",
  "Your child is very out of breath, dizzy or pale.",
  "Your child coughs or chokes while sipping or blowing.",
  "Your child gets very upset and does not calm down.",
  "Anything new or worrying. When in doubt, stop and ask.",
];

export const MOVES: Move[] = [
  {
    id: "bear-crab-walk",
    category: "strength",
    icon: "🐻",
    color: "#fbe4ec",
    title: "Bear and crab walk",
    summary: "Walk on hands and feet like a bear (tummy down) or a crab (tummy up).",
    why: "Pushing through the hands and arms gives the shoulders and tummy muscles good work. Strong shoulders help later with hand play like drawing.",
    needs: [
      {
        item: "A clear stretch of floor",
        swap: "A hallway or the space between two beds",
        kind: "home"
      },
      {
        item: "A target to walk to",
        swap: "A door, a cushion or a favourite toy",
        kind: "home"
      }
    ],
    setup: [
      "Clear a path of 2 to 3 metres. Move chairs and toys away.",
      "A mat, rug or carpet. Avoid slippery tiles in socks; bare feet are best.",
      "Your child starts on hands and feet, facing the target. You kneel at the target."
    ],
    steps: [
      {
        text: "Show the bear walk first: hands and feet on the floor, tummy down, bottom up.",
        icon: "🐻"
      },
      {
        text: "Your child puts hands flat under the shoulders.",
        icon: "✋"
      },
      {
        text: "Walk hand, foot, hand, foot towards the target.",
        icon: "🚪"
      },
      {
        text: "For crab walk: sit, hands behind, lift the tummy up and walk.",
        icon: "🦀"
      }
    ],
    measure: "count",
    unit: "steps",
    levels: [
      {
        amount: 3,
        text: "3 steps"
      },
      {
        amount: 6,
        text: "6 steps"
      },
      {
        amount: 10,
        text: "Across the room"
      },
      {
        amount: 20,
        text: "There and back"
      }
    ],
    checks: [
      "Shoulders stay over the hands",
      "Reaches the target",
      "Rests when tired"
    ],
    lines: {
      intro: "Bear walk to the door!",
      introBig: "Bear walk challenge: reach the door. Let's count your steps.",
      doneRight: "Big strong bear! You made it to the door!",
      tryAgain: "Nice try! Let's walk like a bear once more.",
      easierTip: "Let's do frog hops instead. Squat down and hop, hop!"
    },
    easier: "Frog hops, or bear walk for only 2 steps. Knees can touch the floor.",
    harder: "Crab walk, walk there and back, or carry a soft toy on the tummy in crab walk.",
    safety: [
      "Clear the space first: soft surface, nothing to trip on.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Stop if a joint hurts. Children with Down syndrome often have loose joints: use shorter holds and more rests.",
      "Stop if the arms shake a lot or the elbows lock straight."
    ]
  },
  {
    id: "crab-hold",
    category: "strength",
    icon: "🦀",
    color: "#ffe8e4",
    title: "Crab hold",
    summary: "Lift the hips up like a table and hold still.",
    why: "Holding still against gravity works the tummy, back and arms together. It is a calm, quiet strength game.",
    needs: [
      {
        item: "A soft surface",
        swap: "A rug, mat or folded blanket",
        kind: "optional"
      },
      {
        item: "A picture book (for the easier version)",
        swap: "A phone photo or a toy",
        kind: "optional"
      }
    ],
    setup: [
      "A space as big as your child lying down, with nothing behind them.",
      "A rug or mat. Not a bed (too soft).",
      "Your child sits on the floor, knees bent, feet flat. You sit in front where they can see you."
    ],
    steps: [
      {
        text: "Sit with knees bent and feet flat on the floor.",
        icon: "🧒"
      },
      {
        text: "Put hands on the floor behind, under the shoulders.",
        icon: "✋"
      },
      {
        text: "Lift the bottom up so the tummy is flat like a table.",
        icon: "🦀"
      },
      {
        text: "Hold still while Penguin counts. Then sit down and rest.",
        icon: "⏱️"
      }
    ],
    measure: "seconds",
    unit: "seconds",
    levels: [
      {
        amount: 5,
        text: "5 seconds"
      },
      {
        amount: 10,
        text: "10 seconds"
      },
      {
        amount: 15,
        text: "15 seconds"
      },
      {
        amount: 20,
        text: "20 seconds"
      },
      {
        amount: 30,
        text: "30 seconds"
      }
    ],
    checks: [
      "Hips stay up for the whole time",
      "Hands under the shoulders, feet under the knees",
      "Sits down to rest before tiring"
    ],
    lines: {
      intro: "Lift up like a table and hold… 1, 2, 3!",
      introBig: "Crab hold. Hips up, hold steady. Timer starts now.",
      doneRight: "What a strong table! You held it!",
      tryAgain: "Nice try! Let's lift up like a table once more.",
      easierTip: "Let's lie on our tummy, up on our elbows, and look at a book."
    },
    easier: "Tummy time on forearms: lie on the tummy, prop up on the elbows and look at a book.",
    harder: "Hold a little longer, or lift one foot for 2 seconds.",
    safety: [
      "Clear the space first: soft surface, nothing to trip on.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Stop if a joint hurts. Children with Down syndrome often have loose joints: use shorter holds and more rests.",
      "Stop the moment the hips drop or the position collapses. Rest before the next try."
    ]
  },
  {
    id: "wall-push-ups",
    category: "strength",
    icon: "🧱",
    color: "#fff1ce",
    title: "Wall and chair push-ups",
    summary: "Push away from a wall, or push up from a chair seat.",
    why: "Pushing gives the arms and shoulders strong, organising work. Many children find pushing calming.",
    needs: [
      {
        item: "A clear wall",
        swap: "A closed door or a strong cupboard",
        kind: "home"
      },
      {
        item: "A sturdy chair with no wheels (for chair push-ups)",
        swap: "A low stool or the edge of a bed",
        kind: "optional"
      }
    ],
    setup: [
      "One big step of space in front of the wall.",
      "A floor that does not slip. Bare feet or shoes, not socks.",
      "Your child stands one step from the wall, facing it. You stand to the side."
    ],
    steps: [
      {
        text: "Stand facing the wall, one big step away.",
        icon: "🧍"
      },
      {
        text: "Put both hands flat on the wall at shoulder height.",
        icon: "✋"
      },
      {
        text: "Bend the elbows to bring the nose near the wall.",
        icon: "🧱"
      },
      {
        text: "Push the wall away! Penguin counts each push.",
        icon: "💪"
      }
    ],
    measure: "count",
    unit: "pushes",
    levels: [
      {
        amount: 3,
        text: "3 wall pushes"
      },
      {
        amount: 5,
        text: "5 wall pushes"
      },
      {
        amount: 10,
        text: "10 wall pushes"
      },
      {
        amount: 5,
        text: "5 chair pushes"
      }
    ],
    checks: [
      "Feet stay flat",
      "Back stays straight",
      "Hands at shoulder height"
    ],
    lines: {
      intro: "Push the wall away!",
      introBig: "Wall push-ups. Back straight. Let's count.",
      doneRight: "Wow, you pushed so hard! Strong arms!",
      tryAgain: "Nice try! Let's push the wall once more.",
      easierTip: "Stand a little closer to the wall. Small pushes are great."
    },
    easier: "Stand closer to the wall, or do 2 pushes with a rest.",
    harder: "Stand further back, do chair push-ups, or count to 10.",
    safety: [
      "Clear the space first: soft surface, nothing to trip on.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Stop if a joint hurts. Children with Down syndrome often have loose joints: use shorter holds and more rests.",
      "Use large, sturdy household items and stay close.",
      "For chair push-ups, push the chair against a wall so it cannot slide."
    ]
  },
  {
    id: "carry-mission",
    category: "strength",
    icon: "🧺",
    color: "#dbeef8",
    title: "Carry mission",
    summary: "Carry a light basket or bag to a spot.",
    why: "Carrying and pushing real things gives the body a sense of where it is. It also turns into a helpful chore.",
    needs: [
      {
        item: "A light basket or bag",
        swap: "A cloth shopping bag, a small bucket or a box",
        kind: "needed"
      },
      {
        item: "A soft, light load",
        swap: "Folded clothes, soft toys or a few plastic cups",
        kind: "home"
      }
    ],
    setup: [
      "A clear path from the start to the target, with nothing to trip on.",
      "Any floor. Watch for rugs that slide.",
      "Your child stands at the start holding the basket with both hands. The target (a table or shelf) is in view."
    ],
    steps: [
      {
        text: "Show the target: \"Carry it to the table.\"",
        icon: "🎯"
      },
      {
        text: "Hold the basket with both hands, close to the tummy.",
        icon: "🧺"
      },
      {
        text: "Walk slowly to the target.",
        icon: "🚶"
      },
      {
        text: "Put it down gently. Mission complete!",
        icon: "✅"
      }
    ],
    measure: "count",
    unit: "steps",
    levels: [
      {
        amount: 5,
        text: "A few steps, soft load"
      },
      {
        amount: 10,
        text: "Across the room"
      },
      {
        amount: 20,
        text: "A longer path"
      },
      {
        amount: 20,
        text: "Longer path, slightly heavier load"
      }
    ],
    checks: [
      "The load is light; no straining",
      "Arrives at the target",
      "Holds with both hands"
    ],
    lines: {
      intro: "Mission! Carry the basket to the table.",
      introBig: "Task: carry the shopping bag to the kitchen.",
      doneRight: "Mission complete! Thank you, helper!",
      tryAgain: "Nice try! Let's carry it once more.",
      easierTip: "Let's take one thing out. Lighter is easier."
    },
    easier: "Fewer things in the basket, or a shorter path.",
    harder: "A longer path, push a light box across the floor, or carry the bag up two stairs with you beside.",
    safety: [
      "Clear the space first: soft surface, nothing to trip on.",
      "Keep loads light. Your child should carry without straining.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires."
    ]
  },
  {
    id: "clap-rhymes",
    littleOnly: true,
    category: "coordination",
    icon: "👏",
    color: "#e2ecff",
    title: "Clap and finger rhymes",
    summary: "Clap, pat knees, cross hands and copy finger actions with a song.",
    why: "Using both hands together, and copying, helps with timing and with hand skills like holding a crayon.",
    needs: [
      {
        item: "Nothing needed",
        swap: "Just your hands",
        kind: "home"
      }
    ],
    setup: [
      "Sit facing each other.",
      "Floor or chairs.",
      "Sit close, face to face, so your child can watch your hands."
    ],
    steps: [
      {
        text: "Clap together slowly while Penguin sings.",
        icon: "👏"
      },
      {
        text: "Pat knees, then clap.",
        icon: "🦵"
      },
      {
        text: "Cross hands to touch the other knee.",
        icon: "🤞"
      },
      {
        text: "Copy finger actions: open, shut, count each finger.",
        icon: "🖐️"
      }
    ],
    measure: "count",
    unit: "claps",
    levels: [
      {
        amount: 5,
        text: "Clap only"
      },
      {
        amount: 8,
        text: "Clap and pat"
      },
      {
        amount: 8,
        text: "Crossed hands"
      },
      {
        amount: 10,
        text: "Finger-by-finger rhyme"
      }
    ],
    checks: [
      "Both hands move together",
      "Copies the action",
      "Keeps going for the song"
    ],
    lines: {
      intro: "Clap with me! Clap, clap, clap!",
      introBig: "Copy the rhythm: clap, clap, pat.",
      doneRight: "Lovely clapping! You did it!",
      tryAgain: "Nice try! Let's clap once more, slowly.",
      easierTip: "Let's just clap. Watch my hands first."
    },
    easier: "Clap only, very slowly. Hold your child's hands and clap together.",
    harder: "Cross hands, or copy a pattern (clap, clap, pat).",
    safety: [
      "Keep sessions short, with rests. Stop if the position collapses or your child tires."
    ]
  },
  {
    id: "cushion-course",
    category: "coordination",
    icon: "🛋️",
    color: "#e8e4fb",
    title: "Cushion course",
    summary: "Crawl over a cushion, under a chair and around a bag.",
    why: "Following an order of moves helps with planning and with balance. Crawling gives the arms good work.",
    needs: [
      {
        item: "2 or 3 cushions",
        swap: "Pillows or a folded blanket",
        kind: "needed"
      },
      {
        item: "A sturdy chair with no wheels",
        swap: "A low table to crawl under",
        kind: "needed"
      },
      {
        item: "A bag or box to go around",
        swap: "A bucket or a big toy",
        kind: "needed"
      }
    ],
    setup: [
      "A clear room corner. Move sharp-edged things away.",
      "A rug or carpet is best.",
      "Set out the pieces in a line. Your child starts at one end; you walk beside."
    ],
    steps: [
      {
        text: "Set out the course together: cushion, chair, bag.",
        icon: "🛋️"
      },
      {
        text: "Crawl over the cushion (the hill).",
        icon: "⛰️"
      },
      {
        text: "Crawl under the chair (the bridge).",
        icon: "🌉"
      },
      {
        text: "Walk around the bag (the rock) and back.",
        icon: "🪨"
      }
    ],
    measure: "count",
    unit: "course parts",
    levels: [
      {
        amount: 2,
        text: "2 parts"
      },
      {
        amount: 3,
        text: "3 parts"
      },
      {
        amount: 4,
        text: "4 parts"
      },
      {
        amount: 4,
        text: "4 parts, new order"
      }
    ],
    checks: [
      "Follows the order",
      "Moves safely over and under",
      "Finishes the course"
    ],
    lines: {
      intro: "Over the hill, under the bridge!",
      introBig: "Obstacle course. Follow the order. Ready, go!",
      doneRight: "You did the whole course! Amazing!",
      tryAgain: "Nice try! Let's do the course once more.",
      easierTip: "Let's do just the hill and the bridge."
    },
    easier: "Only 2 parts. Point to each part as your child goes.",
    harder: "Add a 4th part, change the order, or time the course.",
    safety: [
      "Clear the space first: soft surface, nothing to trip on.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Use large, sturdy household items and stay close.",
      "Check the chair is stable before crawling under it. Keep cushions flat so they do not slide."
    ]
  },
  {
    id: "squeeze-pinch-pull",
    category: "hands",
    icon: "🤏",
    color: "#fbe4ec",
    title: "Squeeze, pinch and pull",
    summary: "Squeeze dough, pinch clothespins, pull rubber bands and pick up with tongs.",
    why: "Small, strong hand muscles help with holding a spoon, a crayon and buttons.",
    needs: [
      {
        item: "One squeeze or pinch tool",
        swap: "Chapati dough, clay, clothespins, kitchen tongs or paper to tear",
        kind: "needed"
      },
      {
        item: "Large dried beans to pick up (optional)",
        swap: "Bottle caps or large pasta",
        kind: "optional"
      },
      {
        item: "A rubber band around a bottle (optional)",
        swap: "A hair tie around a tin",
        kind: "optional"
      },
      {
        item: "A small bowl or basket",
        swap: "A cup or a box lid",
        kind: "optional"
      }
    ],
    setup: [
      "A table or a clean floor area.",
      "A flat table or a tray.",
      "Your child sits at the table with feet supported (on the floor or on a box). You sit beside."
    ],
    steps: [
      {
        text: "Pick one tool for today (dough, clothespins, tongs or paper).",
        icon: "🧰"
      },
      {
        text: "Show how: thumb and pointing finger pinch together.",
        icon: "🤏"
      },
      {
        text: "Pinch, squeeze or pull while Penguin counts.",
        icon: "🔢"
      },
      {
        text: "Put each one in the bowl. Fill the basket!",
        icon: "🧺"
      }
    ],
    measure: "count",
    unit: "pinches",
    levels: [
      {
        amount: 5,
        text: "5 pinches or pulls"
      },
      {
        amount: 8,
        text: "8 pinches or pulls"
      },
      {
        amount: 12,
        text: "12 pinches or pulls"
      },
      {
        amount: 15,
        text: "15, with tongs"
      }
    ],
    checks: [
      "Pinches with thumb and finger",
      "Finishes the set",
      "Hands stay comfortable"
    ],
    lines: {
      intro: "Pinch pinch, let's fill the basket!",
      introBig: "Tongs challenge: move the beans to the bowl. Let's count.",
      doneRight: "Strong fingers! The basket is full!",
      tryAgain: "Nice try! Let's pinch once more.",
      easierTip: "Let's squeeze the soft dough instead. Squish, squish!"
    },
    easier: "Squeeze soft dough, or tear paper into strips. Use bigger items.",
    harder: "Use kitchen tongs, pinch clothespins open, or hide beans in dough to find.",
    safety: [
      "Small items (beads, coins, dried beans, cotton balls) can be a choking risk. Use large items and stay close the whole time.",
      "Use large, sturdy household items and stay close.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Count the beans or clips before and after so none go missing.",
      "Dough is for squeezing, not eating. Never push a child to taste it."
    ]
  },
  {
    id: "balance-path",
    category: "balance",
    icon: "🧵",
    color: "#e2ecff",
    title: "Balance path",
    summary: "Walk along a tape line or a rolled towel without stepping off.",
    why: "Walking a narrow line helps balance and body control.",
    needs: [
      {
        item: "Masking tape for a line",
        swap: "A rolled towel, a rope or a row of shoes",
        kind: "needed"
      },
      {
        item: "A soft ball (optional)",
        swap: "Rolled-up socks",
        kind: "optional"
      },
      {
        item: "A basket (optional, for the ball toss)",
        swap: "A bucket or a box",
        kind: "optional"
      }
    ],
    setup: [
      "A clear strip of floor about 2 metres long.",
      "A flat floor. Bare feet are best.",
      "Your child stands at the start of the line. You walk beside, ready to hold a hand."
    ],
    steps: [
      {
        text: "Make a line on the floor together (tape or towel).",
        icon: "📏"
      },
      {
        text: "Stand at the start, arms out like a bird.",
        icon: "🕊️"
      },
      {
        text: "Walk slowly along the line, one foot then the other.",
        icon: "👣"
      },
      {
        text: "At the end, toss the soft ball into the basket (optional).",
        icon: "🧺"
      }
    ],
    measure: "count",
    unit: "metres",
    levels: [
      {
        amount: 2,
        text: "One short line (about 2 metres)"
      },
      {
        amount: 3,
        text: "A longer line"
      },
      {
        amount: 3,
        text: "A line with a turn"
      },
      {
        amount: 4,
        text: "A long line with a ball toss"
      }
    ],
    checks: [
      "Walks the line without stepping off",
      "Moves slowly and steadily",
      "Finishes the line"
    ],
    lines: {
      intro: "Walk the tightrope, slow and steady!",
      introBig: "Balance line. Slow and steady to the end.",
      doneRight: "Super balance! You walked the whole line!",
      tryAgain: "Nice try! Let's walk the line once more.",
      easierTip: "Let's hold hands and walk the line together."
    },
    easier: "Hold your hand, use a wider path (two lines apart), or a shorter line.",
    harder: "A longer line, walk heel-to-toe, add a turn, or toss a ball at the end.",
    safety: [
      "Clear the space first: soft surface, nothing to trip on.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Use flat tape on the floor, not a raised beam. A rolled towel should be flat, not high."
    ]
  },
  {
    id: "squish-burrow",
    category: "calming",
    icon: "🥪",
    color: "#fff1ce",
    title: "Squish and burrow",
    summary: "A calm game with gentle cushion squeezes or burrowing under a blanket.",
    why: "Many children enjoy firm, gentle pressure. It can be a calm, cosy break. This is calming play, not a treatment.",
    needs: [
      {
        item: "2 or 3 large cushions",
        swap: "Pillows or a folded quilt",
        kind: "needed"
      },
      {
        item: "A blanket",
        swap: "A bedsheet or a light quilt",
        kind: "needed"
      }
    ],
    setup: [
      "A quiet corner or a bed.",
      "A mattress or a soft rug.",
      "Your child lies on the tummy or back. Their head and face always stay uncovered."
    ],
    steps: [
      {
        text: "Ask: \"Do you want a squish?\" Only go ahead if your child says yes.",
        icon: "🙋"
      },
      {
        text: "Lay a cushion on the back or legs (never the head).",
        icon: "🛋️"
      },
      {
        text: "Press gently and slowly while Penguin counts.",
        icon: "🥪"
      },
      {
        text: "Lift off. Ask: \"More or stop?\"",
        icon: "✋"
      }
    ],
    measure: "count",
    unit: "squeezes",
    levels: [
      {
        amount: 3,
        text: "3 slow squeezes"
      },
      {
        amount: 5,
        text: "5 slow squeezes"
      },
      {
        amount: 60,
        text: "1 minute burrow",
        measure: "seconds"
      },
      {
        amount: 180,
        text: "3 minute burrow",
        measure: "seconds"
      }
    ],
    checks: [
      "Your child chose it",
      "Stays comfortable and calm",
      "Head and face stay uncovered"
    ],
    lines: {
      intro: "Squish like a sandwich, nice and slow.",
      introBig: "Cushion squeeze. Tell me if you want more or stop.",
      doneRight: "Nice and calm. Well done.",
      tryAgain: "That's okay. Let's try once more, nice and slow.",
      easierTip: "Let's just snuggle under the blanket. You say when to stop."
    },
    easier: "Lighter pressure, fewer squeezes, or just a blanket over the legs.",
    harder: "Not needed. Let your child choose how long. Calm is the goal.",
    safety: [
      "Blanket rolls and burrows only while your child is awake and you are watching. Head and face always uncovered.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Never cover the head or face. Never sit or lean your full weight on your child. Stop at once if your child says stop or looks upset."
    ]
  },
  {
    id: "blow-sip",
    category: "mouth",
    icon: "🥤",
    color: "#dbeef8",
    title: "Blow and sip",
    summary: "Blow a cotton ball or paper ball across the table with a straw.",
    why: "Blowing and sipping are fun ways to practise mouth and breath control.",
    needs: [
      {
        item: "A straw",
        swap: "A rolled paper tube, or blow without a straw",
        kind: "needed"
      },
      {
        item: "A cotton ball or paper ball",
        swap: "A scrunched tissue or a paper boat",
        kind: "needed"
      },
      {
        item: "A small cup (for sipping)",
        swap: "A steel tumbler",
        kind: "optional"
      }
    ],
    setup: [
      "A table.",
      "A smooth, clear table.",
      "Your child sits at the table. Mark a \"home\" line with a cup or tape."
    ],
    steps: [
      {
        text: "Put the ball at the edge of the table.",
        icon: "⚪"
      },
      {
        text: "Take a big breath in through the nose.",
        icon: "👃"
      },
      {
        text: "Blow through the straw to push the ball home.",
        icon: "🌬️"
      },
      {
        text: "Sip some water from the cup with the straw.",
        icon: "🥤"
      }
    ],
    measure: "count",
    unit: "blows",
    levels: [
      {
        amount: 3,
        text: "3 blows"
      },
      {
        amount: 5,
        text: "5 blows"
      },
      {
        amount: 5,
        text: "Ball home in one breath"
      },
      {
        amount: 5,
        text: "Zigzag path"
      }
    ],
    checks: [
      "Moves the ball across the table in one breath",
      "Lips close around the straw",
      "Stays comfortable"
    ],
    lines: {
      intro: "Blow the ball home!",
      introBig: "Straw race: one breath to the finish line.",
      doneRight: "Big breath, the ball is home! Well done!",
      tryAgain: "Nice try! Let's blow once more.",
      easierTip: "Let's blow without the straw. Big puff!"
    },
    easier: "Blow without a straw, use a lighter ball (tissue), or a shorter table.",
    harder: "Blow along a zigzag path, or race the ball in one breath.",
    safety: [
      "Straws and sipping: if your child has trouble swallowing, ask your OT first.",
      "Small items (beads, coins, dried beans, cotton balls) can be a choking risk. Use large items and stay close the whole time.",
      "Keep sessions short, with rests. Stop if the position collapses or your child tires.",
      "Stop if your child feels dizzy. Take a rest between blows. Never let your child suck cotton or paper into the mouth."
    ]
  },
  {
    id: "dress-fasten",
    category: "self-care",
    icon: "👕",
    color: "#e8e4fb",
    title: "Dress and fasten",
    summary: "Practise taking off and putting on a shirt, and doing up buttons, zips or Velcro.",
    why: "Dressing is a daily skill. Small steps build confidence. Taking clothes off is easier, so start there.",
    needs: [
      {
        item: "A spare shirt with big buttons, a zip or Velcro",
        swap: "A parent's shirt (bigger buttons) or a jacket",
        kind: "needed"
      },
      {
        item: "A mirror",
        swap: "A phone camera or a window reflection",
        kind: "optional"
      }
    ],
    setup: [
      "A calm spot with a mirror.",
      "Sit on a chair or the floor.",
      "Your child sits in front of the mirror. You sit behind or beside, to help with the next step."
    ],
    steps: [
      {
        text: "Start with taking off (it is easier): one arm out.",
        icon: "👕"
      },
      {
        text: "Practise one fastener: open the Velcro, zip or button.",
        icon: "🔘"
      },
      {
        text: "Your child does one step. You help with the next.",
        icon: "🤝"
      },
      {
        text: "Look in the mirror. All done!",
        icon: "🪞"
      }
    ],
    measure: "count",
    unit: "fasteners",
    levels: [
      {
        amount: 1,
        text: "One fastener, undoing"
      },
      {
        amount: 1,
        text: "One fastener, doing up"
      },
      {
        amount: 3,
        text: "Three fasteners"
      },
      {
        amount: 5,
        text: "A whole shirt"
      }
    ],
    checks: [
      "Your child does the step",
      "Parent helps with the next step",
      "Stays calm and interested"
    ],
    lines: {
      intro: "Let's button up, one at a time.",
      introBig: "Dressing task: do up the buttons yourself.",
      doneRight: "You did it yourself! Look in the mirror!",
      tryAgain: "Nice try! Let's do it once more, slowly.",
      easierTip: "Let's start with Velcro. Rip, stick!"
    },
    easier: "Undo only, use Velcro, or use bigger buttons.",
    harder: "Small buttons, a zip from the bottom, a belt or shoelaces.",
    safety: [
      "Keep sessions short, with rests. Stop if the position collapses or your child tires."
    ]
  }
];
