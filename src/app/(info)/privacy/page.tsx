import { cardStyle, colors } from "@/components/ui";

// When a change here is one people must agree to again, raise convex/privacyVersion.ts too.
const PARTS: { title: string; points: string[] }[] = [
  {
    title: "What we keep",
    points: [
      "Your name and email address, from your Google account.",
      "Your child's name or nickname, and age if you add it.",
      "When the teddy noticed crying or a fall, and what you answered.",
      "Reminders you write, and whether medicine was marked as given.",
      "Game results, and the signs you teach.",
      "The teddy's latest location, if it has GPS. We keep no history of places.",
      "Your phone's notification address, if you turn notifications on.",
    ],
  },
  {
    title: "What we don't keep",
    points: [
      "Recordings. The teddy listens for crying by itself and sends only an alert, never the sound.",
      "Your child's voice from the speech game. It stays on your phone, unless you turn on \"Penguin listens\": then your browser may send the sound to its maker, such as Google or Apple.",
      "Your emergency contact. It stays on your phone.",
    ],
  },
  {
    title: "Photos of signs",
    points: ["The teddy takes photos only when a sign is being read or taught. They are deleted after about a day. For signs you teach, we keep the positions of the fingers, not the photo."],
  },
  {
    title: "Who can see it",
    points: [
      "You and the people you invite to your family. The first parent can remove anyone.",
      "The Upsaathi team, only when needed to run or repair the service.",
      "We don't sell data or show adverts.",
    ],
  },
  {
    title: "Companies that help us",
    points: [
      "Convex stores the data and Vercel shows the app. Their computers may be outside India.",
      "Google signs you in, and turns the teddy's sentences into speech. That includes the titles of your reminders, so don't put private details in a title.",
      "Your phone's maker or browser delivers notifications.",
      "If you open the teddy's place in Google Maps, Google sees that place.",
    ],
  },
  {
    title: "Deleting it",
    points: [
      "The first parent can delete everything at once in Profile. It can't be undone.",
      "Others can delete their own account in Profile.",
      "Until then we keep the data, so that reports work.",
    ],
  },
  {
    title: "Please remember",
    points: ["The teddy can miss crying or a fall, or be wrong. It doesn't replace looking after your child, and it isn't a medical device."],
  },
  { title: "Questions", points: ["Ask the Upsaathi team, using the support address on Google's sign-in page."] },
];

export default function PrivacyPage() {
  return (
    <div style={{ padding: "24px 20px 48px", display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* A plain link: the app has its own layout, so this has to load it afresh */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" style={{ alignSelf: "flex-start", padding: "10px 0", color: colors.primary, fontWeight: 600 }}>Open Upsaathi</a>
      <h1 style={{ fontSize: "1.7rem", fontWeight: 800, lineHeight: 1.25 }}>How we handle your data</h1>
      <p>Upsaathi is about a child, so we keep as little as we can. This page says what we keep, in plain words. December 2026.</p>
      {PARTS.map((part) => (
        <section key={part.title} style={cardStyle}>
          <h2 style={{ fontSize: "1.1rem", marginBottom: "8px" }}>{part.title}</h2>
          <ul style={{ paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>{part.points.map((point) => <li key={point}>{point}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
