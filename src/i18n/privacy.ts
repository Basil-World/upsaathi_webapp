import type { Language } from "../../convex/language";

// The privacy page in both languages. The English text counts; a legal adviser and a native
// speaker should check both. When a change here is one people must agree to again, raise
// convex/privacyVersion.ts too.

type Text = Record<Language, string>;

export const INTRO: Text = {
  en: "Upsaathi is about a child, so we keep as little as we can. This page says what we keep, in plain words. December 2026.",
  ml: "Upsaathi ഒരു കുട്ടിയെക്കുറിച്ചുള്ളതാണ്. അതുകൊണ്ട് കഴിയുന്നത്ര കുറച്ച് വിവരങ്ങളേ ഞങ്ങൾ സൂക്ഷിക്കൂ. എന്തെല്ലാമെന്ന് ഈ പേജ് ലളിതമായി പറയുന്നു. ഡിസംബർ 2026.",
};
export const OPEN_APP: Text = { en: "Open Upsaathi", ml: "Upsaathi തുറക്കുക" };

export const PARTS: { title: Text; points: Text[] }[] = [
  {
    title: { en: "What we keep", ml: "ഞങ്ങൾ സൂക്ഷിക്കുന്നത്" },
    points: [
      { en: "Your name and email address, from your Google account.", ml: "Google അക്കൗണ്ടിൽ നിന്നുള്ള നിങ്ങളുടെ പേരും ഇമെയിൽ വിലാസവും." },
      { en: "Your child's name or nickname, and age if you add it.", ml: "കുട്ടിയുടെ പേര് അല്ലെങ്കിൽ ഓമനപ്പേര്, നിങ്ങൾ ചേർത്താൽ വയസ്സും." },
      { en: "When the teddy noticed crying or a fall, and what you answered.", ml: "ടെഡി കരച്ചിലോ വീഴ്ചയോ ശ്രദ്ധിച്ച സമയവും നിങ്ങൾ നൽകിയ ഉത്തരവും." },
      { en: "Reminders you write, and whether medicine was marked as given.", ml: "നിങ്ങൾ എഴുതുന്ന റിമൈൻഡറുകൾ, മരുന്ന് കൊടുത്തതായി രേഖപ്പെടുത്തിയോ എന്നത്." },
      { en: "Game results, and the signs you teach.", ml: "കളികളുടെ ഫലം, നിങ്ങൾ പഠിപ്പിക്കുന്ന ആംഗ്യങ്ങൾ." },
      { en: "The teddy's latest location, if it has GPS. We keep no history of places.", ml: "GPS ഉണ്ടെങ്കിൽ ടെഡിയുടെ ഏറ്റവും പുതിയ സ്ഥലം. മുമ്പ് പോയ സ്ഥലങ്ങൾ സൂക്ഷിക്കില്ല." },
      { en: "Your phone's notification address, if you turn notifications on.", ml: "അറിയിപ്പുകൾ ഓണാക്കിയാൽ, അവ അയയ്ക്കാനുള്ള നിങ്ങളുടെ ഫോണിന്റെ വിലാസം." },
    ],
  },
  {
    title: { en: "What we don't keep", ml: "ഞങ്ങൾ സൂക്ഷിക്കാത്തത്" },
    points: [
      { en: "Recordings. The teddy listens for crying by itself and sends only an alert, never the sound.", ml: "ശബ്ദ റെക്കോർഡിംഗുകൾ. ടെഡി സ്വയം കരച്ചിൽ തിരിച്ചറിഞ്ഞ് അറിയിപ്പ് മാത്രം അയയ്ക്കും, ശബ്ദം ഒരിക്കലും അയയ്ക്കില്ല." },
      { en: "Your child's voice from the speech game. It stays on your phone, unless you turn on \"Penguin listens\": then your browser may send the sound to its maker, such as Google or Apple.", ml: "സംസാര കളിയിലെ കുട്ടിയുടെ ശബ്ദം. അത് നിങ്ങളുടെ ഫോണിൽ തന്നെ ഇരിക്കും. എന്നാൽ \"Penguin listens\" ഓണാക്കിയാൽ, നിങ്ങളുടെ ബ്രൗസർ ആ ശബ്ദം അതിന്റെ നിർമ്മാതാക്കൾക്ക് (Google, Apple പോലെ) അയച്ചേക്കാം." },
      { en: "Your emergency contact. It stays on your phone.", ml: "നിങ്ങളുടെ അടിയന്തര നമ്പർ. അത് നിങ്ങളുടെ ഫോണിൽ മാത്രം." },
    ],
  },
  {
    title: { en: "Photos of signs", ml: "ആംഗ്യങ്ങളുടെ ഫോട്ടോകൾ" },
    points: [
      { en: "The teddy takes photos only when a sign is being read or taught. They are deleted after about a day. For signs you teach, we keep the positions of the fingers, not the photo.", ml: "ആംഗ്യം വായിക്കുമ്പോഴോ പഠിപ്പിക്കുമ്പോഴോ മാത്രമേ ടെഡി ഫോട്ടോ എടുക്കൂ. ഏകദേശം ഒരു ദിവസം കഴിഞ്ഞാൽ അവ ഡിലീറ്റ് ചെയ്യും. നിങ്ങൾ പഠിപ്പിക്കുന്ന ആംഗ്യങ്ങളിൽ വിരലുകളുടെ സ്ഥാനം മാത്രമാണ് സൂക്ഷിക്കുന്നത്, ഫോട്ടോ അല്ല." },
    ],
  },
  {
    title: { en: "Who can see it", ml: "ആർക്കൊക്കെ കാണാം" },
    points: [
      { en: "You and the people you invite to your family. The first parent can remove anyone.", ml: "നിങ്ങൾക്കും കുടുംബത്തിലേക്ക് നിങ്ങൾ ക്ഷണിക്കുന്നവർക്കും. ആദ്യത്തെ രക്ഷിതാവിന് ആരെയും ഒഴിവാക്കാം." },
      { en: "The Upsaathi team, only when needed to run or repair the service.", ml: "Upsaathi ടീമിന്, സേവനം നടത്താനോ ശരിയാക്കാനോ ആവശ്യമുള്ളപ്പോൾ മാത്രം." },
      { en: "We don't sell data or show adverts.", ml: "ഞങ്ങൾ വിവരങ്ങൾ വിൽക്കുകയോ പരസ്യം കാണിക്കുകയോ ഇല്ല." },
    ],
  },
  {
    title: { en: "Companies that help us", ml: "ഞങ്ങളെ സഹായിക്കുന്ന കമ്പനികൾ" },
    points: [
      { en: "Convex stores the data and Vercel shows the app. Their computers may be outside India.", ml: "Convex വിവരങ്ങൾ സൂക്ഷിക്കുന്നു, Vercel ആപ്പ് കാണിക്കുന്നു. അവരുടെ കമ്പ്യൂട്ടറുകൾ ഇന്ത്യയ്ക്ക് പുറത്തായിരിക്കാം." },
      { en: "Google signs you in, and turns the teddy's sentences into speech. That includes the titles of your reminders, so don't put private details in a title.", ml: "സൈൻ ഇൻ ചെയ്യുന്നതും ടെഡിയുടെ വാക്യങ്ങൾ ശബ്ദമാക്കുന്നതും Google വഴിയാണ്. റിമൈൻഡറിൽ എഴുതുന്നതും ഇതിൽപ്പെടും. അതുകൊണ്ട് സ്വകാര്യ കാര്യങ്ങൾ അതിൽ എഴുതരുത്." },
      { en: "Your phone's maker or browser delivers notifications.", ml: "അറിയിപ്പുകൾ എത്തിക്കുന്നത് നിങ്ങളുടെ ഫോണിന്റെയോ ബ്രൗസറിന്റെയോ നിർമ്മാതാക്കളാണ്." },
      { en: "If you open the teddy's place in Google Maps, Google sees that place.", ml: "ടെഡിയുടെ സ്ഥലം Google Maps-ൽ തുറന്നാൽ Google ആ സ്ഥലം കാണും." },
    ],
  },
  {
    title: { en: "Deleting it", ml: "ഡിലീറ്റ് ചെയ്യാൻ" },
    points: [
      { en: "The first parent can delete everything at once in Profile. It can't be undone.", ml: "ആദ്യത്തെ രക്ഷിതാവിന് പ്രൊഫൈലിൽ നിന്ന് എല്ലാം ഒരുമിച്ച് ഡിലീറ്റ് ചെയ്യാം. അത് തിരിച്ചെടുക്കാനാവില്ല." },
      { en: "Others can delete their own account in Profile.", ml: "മറ്റുള്ളവർക്ക് സ്വന്തം അക്കൗണ്ട് പ്രൊഫൈലിൽ നിന്ന് ഡിലീറ്റ് ചെയ്യാം." },
      { en: "Until then we keep the data, so that reports work.", ml: "റിപ്പോർട്ടുകൾക്ക് ആവശ്യമായതിനാൽ അതുവരെ ഞങ്ങൾ വിവരങ്ങൾ സൂക്ഷിക്കും." },
    ],
  },
  {
    title: { en: "Please remember", ml: "ദയവായി ഓർക്കുക" },
    points: [
      { en: "The teddy can miss crying or a fall, or be wrong. It doesn't replace looking after your child, and it isn't a medical device.", ml: "ടെഡി കരച്ചിലോ വീഴ്ചയോ ശ്രദ്ധിക്കാതെ പോകാം, തെറ്റുപറ്റാം. നിങ്ങൾ കുട്ടിയെ നോക്കുന്നതിന് ഇത് പകരമല്ല. ഇതൊരു മെഡിക്കൽ ഉപകരണവുമല്ല." },
    ],
  },
  {
    title: { en: "Questions", ml: "ചോദ്യങ്ങൾ" },
    points: [{ en: "Ask the Upsaathi team, using the support address on Google's sign-in page.", ml: "Google സൈൻ ഇൻ പേജിലുള്ള സഹായ വിലാസത്തിൽ Upsaathi ടീമിനോട് ചോദിക്കുക." }],
  },
];
