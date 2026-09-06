const { analyzeSpeech } = require('./speechAnalysis.js');

console.log("apple vs banana:", analyzeSpeech("banana", "apple"));
console.log("cat vs completely wrong:", analyzeSpeech("completely wrong text", "cat"));
console.log("cat vs cat:", analyzeSpeech("cat", "cat"));
