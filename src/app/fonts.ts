import { Anek_Malayalam, Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
// Phones have very different Malayalam letters, often large and thin. These match Inter in size
// and weight. Only fetched when there is Malayalam on the page (globals.css uses both).
const malayalam = Anek_Malayalam({ subsets: ["malayalam"], axes: ["wdth"], variable: "--font-malayalam", preload: false });

export const fonts = `${inter.variable} ${malayalam.variable}`;
