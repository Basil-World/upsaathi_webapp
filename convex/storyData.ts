// Bedtime stories, written for Upsaathi. Kept with the backend so the teddy can only be
// asked to read these pages. A page is one message to the teddy: at most 500 characters.

export type Story = { id: string; title: string; art: string; color: string; pages: { text: string; art: string }[] };

export const STORIES: Story[] = [
  {
    id: "sleepy-moon",
    title: "Penguin and the sleepy moon",
    art: "🌙",
    color: "#3A3F96",
    pages: [
      { art: "🌙", text: "One quiet night, Penguin looked up at the sky. The moon was round and bright. And then, very slowly, the moon gave a big, soft yawn." },
      { art: "🐧", text: "\"Moon, why are you yawning?\" asked Penguin. The moon smiled. \"I shine all night long,\" it said. \"Everyone needs to rest. Even me.\"" },
      { art: "☁️", text: "Penguin had an idea. \"I will ask the clouds to help.\" One by one, the clouds came. They were white and warm, like a big blanket." },
      { art: "✨", text: "The clouds tucked the moon in, very gently. A small star said, \"I will keep a little light on.\" Now the sky was soft and dim." },
      { art: "🛏️", text: "Penguin walked home on quiet feet. Pat, pat, pat. Penguin climbed into bed and pulled up the blanket. It was just as warm as a cloud." },
      { art: "💤", text: "\"Goodnight, Moon,\" said Penguin. \"Goodnight, Penguin,\" said the moon. Penguin closed both eyes, took one slow breath, and fell asleep." },
    ],
  },
  {
    id: "slow-turtle",
    title: "The slow little turtle",
    art: "🐢",
    color: "#2E6F73",
    pages: [
      { art: "🐢", text: "Little Turtle was walking home. The sun was going down, and the sky was orange. Turtle walked slowly. Step, and step, and step." },
      { art: "🐇", text: "Rabbit ran past. \"Hurry, Turtle!\" said Rabbit. Turtle smiled. \"I like slow,\" said Turtle. \"When I am slow, I see nice things.\"" },
      { art: "🌼", text: "Turtle saw a yellow flower closing its petals for the night. \"Sleep well, Flower,\" said Turtle. Step, and step, and step." },
      { art: "🐦", text: "Turtle saw a bird tucking its head under its wing. \"Sleep well, Bird,\" said Turtle. Step, and step, and step." },
      { art: "🏡", text: "Now Turtle was home. Mama Turtle was waiting. \"What did you see today?\" she asked. Turtle told her about the flower and the bird." },
      { art: "🌙", text: "Then Turtle pulled in one foot, and the other foot, and tucked in a sleepy head. \"Sleep well, Turtle,\" said Mama. And Turtle did." },
    ],
  },
  {
    id: "elephant-goodnight",
    title: "Elephant says goodnight",
    art: "🐘",
    color: "#5B5E8F",
    pages: [
      { art: "🐘", text: "Baby Elephant was not sleepy yet. \"First I want to say goodnight to everyone,\" said Baby Elephant. \"Then let us go together,\" said Mama." },
      { art: "🐒", text: "They went to the big tree. The monkeys were cuddled close together. \"Goodnight, monkeys,\" said Baby Elephant, in a soft voice." },
      { art: "🐟", text: "They went to the river. The water was still. The little fish were resting. \"Goodnight, fish,\" said Baby Elephant, in a softer voice." },
      { art: "🦌", text: "They went to the tall grass. The deer were lying down. \"Goodnight, deer,\" said Baby Elephant, in the softest voice of all." },
      { art: "🌾", text: "Now Baby Elephant's legs felt heavy. Baby Elephant's ears felt heavy too. \"Mama, may I lie down here, next to you?\"" },
      { art: "💤", text: "Mama put her long trunk around her baby. \"Goodnight, my little one,\" she said. But Baby Elephant was already asleep." },
    ],
  },
  {
    id: "whispering-star",
    title: "The star who whispered",
    art: "⭐",
    color: "#2B3A7A",
    pages: [
      { art: "⭐", text: "High up in the sky lived a very small star. The other stars were big and bright. The small star had only a tiny light and a tiny voice." },
      { art: "🏠", text: "One night, the small star looked down and saw a child who could not sleep. \"I wish I could help,\" whispered the star." },
      { art: "👂", text: "The child looked up. \"Did somebody whisper?\" The star was happy. \"Yes, it is me,\" it said. \"I am small, but I am here.\"" },
      { art: "🌬️", text: "\"Breathe in with me,\" whispered the star, and its light grew a little. \"Now breathe out,\" it whispered, and its light grew soft again." },
      { art: "✨", text: "Breathe in. Breathe out. In, and out. The child felt calm and warm. The room was quiet, and the star was still there." },
      { art: "💤", text: "\"I will be here tomorrow too,\" whispered the star. The child smiled, and closed both eyes, and slept until morning." },
    ],
  },
  {
    id: "bedtime-train",
    title: "The bedtime train",
    art: "🚂",
    color: "#7A4B79",
    pages: [
      { art: "🚂", text: "All aboard the bedtime train! It is a very quiet train. It does not say choo choo. It says shh, shh, shh." },
      { art: "🧸", text: "At the first stop, a teddy bear gets on. The teddy sits by the window and holds a little pillow. Shh, shh, shh, goes the train." },
      { art: "🐑", text: "At the next stop, three woolly sheep get on. One sheep, two sheep, three sheep. They sit close together. Shh, shh, shh." },
      { art: "🌳", text: "The train rolls past dark green trees. It rolls past a sleepy village. One by one, the lights in the windows go out." },
      { art: "🌙", text: "The moon comes along for the ride. The train goes slower now. Shh. And slower. Shh. And slower still." },
      { art: "🛏️", text: "Last stop, your own warm bed. The teddy is asleep. The sheep are asleep. Close your eyes, little one. Goodnight." },
    ],
  },
];

export const storyById = (id: string) => STORIES.find((s) => s.id === id);
