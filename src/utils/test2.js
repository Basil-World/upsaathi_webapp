function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshteinDistance(s1, s2) {
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }

  return dp[m][n];
}

function analyzeSpeech(spokenText, targetText) {
  const cleanSpoken = normalizeText(spokenText);
  const cleanTarget = normalizeText(targetText);

  if (!cleanSpoken) return { score: 0 };

  if (cleanSpoken === cleanTarget) return { score: 100 };

  const targetWords = cleanTarget.split(" ").filter(Boolean);
  const spokenWords = cleanSpoken.split(" ").filter(Boolean);

  const matchedWords = [];
  const diffParts = [];

  targetWords.forEach((tw) => {
    if (spokenWords.includes(tw)) {
      matchedWords.push(tw);
    } else {
      let bestDist = 999;
      spokenWords.forEach((sw) => {
        const d = levenshteinDistance(tw, sw);
        if (d < bestDist) bestDist = d;
      });

      const allowedTolerance = tw.length > 4 ? 1 : 0;
      if (bestDist <= allowedTolerance) {
        matchedWords.push(tw);
      }
    }
  });

  const maxLen = Math.max(cleanTarget.length, cleanSpoken.length);
  const totalDist = levenshteinDistance(cleanTarget, cleanSpoken);
  const rawSimilarity = Math.max(0, 1 - totalDist / maxLen);

  const tokenRatio = targetWords.length > 0 ? matchedWords.length / targetWords.length : 0;

  let score;
  if (matchedWords.length === 0) {
    score = Math.round(rawSimilarity * 50);
  } else {
    score = Math.round((rawSimilarity * 0.4 + tokenRatio * 0.6) * 100);
  }
  return score;
}

console.log("banana vs apple:", analyzeSpeech("banana", "apple"));
console.log("completely wrong vs apple:", analyzeSpeech("completely wrong", "apple"));
console.log("apple vs apple:", analyzeSpeech("apple", "apple"));
console.log("apply vs apple:", analyzeSpeech("apply", "apple"));
console.log("whatever vs apple:", analyzeSpeech("whatever", "apple"));
console.log("apple vs cat:", analyzeSpeech("apple", "cat"));
