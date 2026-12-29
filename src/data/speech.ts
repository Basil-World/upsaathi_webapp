// Speech practice: early sounds, from the sound alone to two words together.
// A first draft. A speech therapist should review the words and mouth tips.

export type SpeechItem = { text: string; icon: string; parts?: string };
export type Sound = { id: string; letter: string; icon: string; color: string; tip: string; levels: { name: string; items: SpeechItem[] }[] };

const sound = (id: string, icon: string, color: string, tip: string, sounds: SpeechItem[], words: SpeechItem[], pairs: SpeechItem[]): Sound => ({
  id,
  letter: id.toUpperCase(),
  icon,
  color,
  tip,
  levels: [
    { name: "Sound", items: sounds },
    { name: "Word", items: words },
    { name: "Two words", items: pairs },
  ],
});
const it = (text: string, icon: string, parts?: string): SpeechItem => ({ text, icon, parts });

export const SOUNDS: Sound[] = [
  sound("m", "🥭", "#FFE3B0", "Lips together, then hum.",
    [it("ma ma ma", "👩"), it("moo moo", "🐄"), it("me me me", "🙋")],
    [it("mango", "🥭", "man · go"), it("moon", "🌙"), it("milk", "🥛"), it("mouse", "🐭"), it("monkey", "🐒", "mon · key")],
    [it("more milk", "🥛"), it("my mango", "🥭"), it("big moon", "🌕"), it("hello monkey", "🐒"), it("me too", "🙋")]),
  sound("b", "⚽", "#CFE6FF", "Lips together, then pop them open.",
    [it("ba ba ba", "🐑"), it("boo boo", "👻"), it("bee bee", "🐝")],
    [it("ball", "⚽"), it("bus", "🚌"), it("banana", "🍌", "ba · na · na"), it("book", "📖"), it("bird", "🐦")],
    [it("big ball", "⚽"), it("blue bus", "🚌"), it("my book", "📖"), it("bye bird", "🐦"), it("banana please", "🍌")]),
  sound("p", "🦚", "#D9F0DC", "Lips together, then a small puff of air.",
    [it("pa pa pa", "👨"), it("pop pop", "🫧"), it("pee pee po", "🎺")],
    [it("peacock", "🦚", "pea · cock"), it("pen", "🖊️"), it("pig", "🐷"), it("potato", "🥔", "po · ta · to"), it("puppy", "🐶", "pup · py")],
    [it("pink pig", "🐷"), it("my puppy", "🐶"), it("open please", "🚪"), it("red pen", "🖊️"), it("hot potato", "🥔")]),
  sound("t", "🐯", "#FFE0CC", "Tongue tip behind the top teeth, then let go.",
    [it("ta ta ta", "👋"), it("toot toot", "🚂"), it("tick tick", "⏰")],
    [it("tiger", "🐯", "ti · ger"), it("tea", "🍵"), it("tree", "🌳"), it("tomato", "🍅", "to · ma · to"), it("two", "2️⃣")],
    [it("two trees", "🌳"), it("hot tea", "🍵"), it("big tiger", "🐯"), it("my turn", "🙋"), it("red tomato", "🍅")]),
  sound("k", "🪁", "#E9DDFB", "Back of the tongue up, then let go.",
    [it("ka ka ka", "🐦‍⬛"), it("coo coo", "🕊️"), it("key key", "🔑")],
    [it("kite", "🪁"), it("cat", "🐱"), it("cup", "🥤"), it("cow", "🐄"), it("key", "🔑")],
    [it("my cat", "🐱"), it("big cow", "🐄"), it("fly kite", "🪁"), it("cup please", "🥤"), it("car key", "🔑")]),
  sound("s", "☀️", "#FFF2B8", "Teeth close together, and let the air hiss out.",
    [it("sa sa sa", "🎵"), it("so so so", "🎶"), it("see see", "👀")],
    [it("sun", "☀️"), it("sock", "🧦"), it("soap", "🧼"), it("seven", "7️⃣", "se · ven"), it("sit", "🪑")],
    [it("sit down", "🪑"), it("hot sun", "☀️"), it("my sock", "🧦"), it("see bus", "🚌"), it("more soap", "🧼")]),
];
