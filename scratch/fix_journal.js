const fs = require('fs');
const path = 'C:\\Users\\Fayha Nazrin\\Desktop\\projects\\Upsaathi\\upsaathi_webapp\\src\\app\\(companion)\\journal\\page.tsx';
let content = fs.readFileSync(path, 'utf8');

// Replace standard header with Wave Header
content = content.replace(/<header className="sticky top-0 z-30 bg-\[var\(--bg-color\)\]\/90 backdrop-blur-md border-b border-\[var\(--border-color\)\] px-4 py-3">[\s\S]*?<\/header>/, 
`{/* Decorative Wave Background */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
          <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
          <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
        </svg>
      </div>

      <header style={{ position: "relative", zIndex: 1, padding: "110px 24px 20px 24px" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 style={{ margin: "2px 0 0", fontSize: "1.6rem", fontWeight: 800, color: "#111" }}>{t('journal.title')}</h1>
            <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#555" }}>
              {t('journal.subtitle')}
            </p>
          </div>
          <button
            onClick={() => {
              setCurrentForm(createEmptyJournalEntry(getTodayDateString()));
              setActiveTab("log");
            }}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Today</span>
          </button>
        </div>

        {/* Tab Switcher Navigation */}
        <div className="flex gap-2 mt-4 p-1 bg-white rounded-xl border border-slate-200 shadow-sm">
          <button
            onClick={() => setActiveTab("analytics")}
            className={\`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition \${
              activeTab === "analytics"
                ? "bg-indigo-600 text-white shadow"
                : "text-slate-500 hover:text-slate-700"
            }\`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab("log")}
            className={\`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition \${
              activeTab === "log"
                ? "bg-indigo-600 text-white shadow"
                : "text-slate-500 hover:text-slate-700"
            }\`}
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>Log Habits</span>
          </button>

          <button
            onClick={() => setActiveTab("timeline")}
            className={\`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition \${
              activeTab === "timeline"
                ? "bg-indigo-600 text-white shadow"
                : "text-slate-500 hover:text-slate-700"
            }\`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History (\${entries.length})</span>
          </button>
        </div>
      </header>`);

content = content.replace(/<div className="pb-24">/, `<div style={{ position: "relative", minHeight: "100vh", backgroundColor: "#FAFAFA", paddingBottom: "100px" }}>`);

// Ensure main has proper zIndex
content = content.replace(/<main className="px-4 py-4 max-w-xl mx-auto space-y-4">/, `<main style={{ position: "relative", zIndex: 1 }} className="px-4 py-4 max-w-xl mx-auto space-y-4">`);

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed journal');
