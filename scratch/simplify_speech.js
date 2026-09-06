const fs = require('fs');

const path = 'C:\\Users\\Fayha Nazrin\\Desktop\\projects\\Upsaathi\\upsaathi_webapp\\src\\app\\(companion)\\speech-therapy\\page.tsx';
let content = fs.readFileSync(path, 'utf8');

// 1. Remove Confetti
content = content.replace(/function triggerConfetti[\s\S]*?render\(\);\n}/, '// Gamification removed');
content = content.replace(/triggerConfetti\(canvasRef\.current\);/g, '');
content = content.replace(/<canvas[\s\S]*?<\/canvas>/, '');

// 2. Remove Gamification Header
content = content.replace(/<header[\s\S]*?<\/header>/, `<header style={{ marginBottom: "16px" }}>
        <h1 style={{ margin: "10px 0 20px", fontSize: "1.8rem", fontWeight: 800 }}>{t('speech.title') || "Speech Therapy"}</h1>
      </header>`);

// 3. Simplify Tabs
content = content.replace(/<div\n\s*style={{\n\s*display: "flex",\n\s*background: "#EEF2F6",\n\s*borderRadius: "12px",[\s\S]*?Custom Words \({customList\.length}\)\n\s*<\/button>\n\n\s*<button[\s\S]*?Progress\n\s*<\/button>\n\s*<\/div>/, `<div style={{ display: "flex", gap: "20px", marginBottom: "24px", borderBottom: "1px solid #E2E8F0", paddingBottom: "10px" }}>
        {["practice", "custom", "dashboard"].map(tab => (
          <button
            key={tab}
            onClick={() => { playSoundFX("pop"); setActiveTab(tab as any); }}
            style={{
              background: "none", border: "none",
              color: activeTab === tab ? "var(--text-main)" : "var(--text-muted)",
              fontWeight: activeTab === tab ? 700 : 500,
              fontSize: "1rem", cursor: "pointer", textTransform: "capitalize",
              borderBottom: activeTab === tab ? "2px solid var(--text-main)" : "none",
              paddingBottom: "8px", marginBottom: "-11px"
            }}
          >
            {tab === "practice" ? "Practice" : tab === "custom" ? \`Custom (\${customList.length})\` : "Progress"}
          </button>
        ))}
      </div>`);

// 4. Simplify Category Filter & Counter
content = content.replace(/<div\n\s*style={{\n\s*display: "flex",\n\s*gap: "8px",\n\s*overflowX: "auto",[\s\S]*?{currentWord \? \(\n\s*<div>\n\s*{\/\* Word Navigation Counter & Repetition Goal \*\/}\n\s*<div[\s\S]*?<span>\n\s*Word {currentIndex \+ 1} of {filteredWords\.length}\n\s*<\/span>\n\n\s*{\/\* Repetition Frequency Customizer \*\/}\n\s*<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>\n\s*<span style={{ fontSize: "0\.75rem" }}>Goal:<\/span>[\s\S]*?<\/button>\n\s*\)\)}\n\s*<\/div>\n\s*<\/div>/, `{currentWord ? (
            <div>
              {/* Category & Counter */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <select
                  value={selectedCategory}
                  onChange={(e) => { playSoundFX("pop"); setSelectedCategory(e.target.value); setCurrentIndex(0); }}
                  style={{
                    padding: "8px 12px", borderRadius: "10px", border: "1px solid #E2E8F0",
                    background: "#FFF", fontSize: "0.9rem", fontWeight: 600, outline: "none"
                  }}
                >
                  {["All", "Everyday", "Feelings", "Articulation", "Twisters", "Custom"].map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: 500 }}>
                  {currentIndex + 1} / {filteredWords.length}
                </span>
              </div>`);

// 5. Remove Category Tags
content = content.replace(/{\/\* Category & Difficulty Tag \*\/}[\s\S]*?{\/\* Target Word \*\/}/, '{/* Target Word */}');

// 6. Remove passed reps bubbles
content = content.replace(/{\/\* Repetition Stepper Indicator \*\/}[\s\S]*?{\/\* Turn-Based Interactive Stage Display \*\/}/, '{/* Turn-Based Interactive Stage Display */}');

// 7. Simplify Evaluated View (Word Mastered)
content = content.replace(/{\/\* Word Mastered Celebration View \*\/}[\s\S]*?{\/\* Mic Error Notice \*\/}/, `/* Word Mastered Celebration View */
                  <div style={{ padding: "20px 0" }}>
                    <div style={{ fontSize: "40px", marginBottom: "10px" }}>✨</div>
                    <h3 style={{ margin: "0 0 16px", color: "var(--text-main)", fontSize: "1.2rem" }}>Great job!</h3>
                    
                    <div style={{ display: "flex", justifyContent: "center", gap: "12px" }}>
                      <button
                        onClick={handleResetCurrentWord}
                        style={{ padding: "12px 20px", fontSize: "0.95rem", background: "#F1F5F9", border: "none", borderRadius: "12px", cursor: "pointer", fontWeight: 600 }}
                      >
                        Repeat
                      </button>
                      <button
                        onClick={handleNextWord}
                        className="btn btn-primary"
                        style={{ padding: "12px 24px", fontSize: "0.95rem", borderRadius: "12px", background: "var(--text-main)", color: "white", border: "none", cursor: "pointer" }}
                      >
                        Next Word
                      </button>
                    </div>
                  </div>
                )}

                {/* Mic Error Notice */}`);

// 8. Remove Hear Model Only / Auto Advance
content = content.replace(/{\/\* Re-listen & Auto-advance controls \*\/}[\s\S]*?{\/\* Bottom Card Navigation Arrows \*\/}/, '{/* Bottom Card Navigation Arrows */}');

// Default targetReps to 1 for quick progress in minimal mode
content = content.replace(/setTargetReps\(all\[0\]\.targetRepetitions \|\| 3\);/g, 'setTargetReps(1);');
content = content.replace(/setTargetReps\(currentWord\.targetRepetitions \|\| 3\);/g, 'setTargetReps(1);');

fs.writeFileSync(path, content, 'utf8');
console.log('Simplified successfully!');
