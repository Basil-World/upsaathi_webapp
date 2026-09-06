const fs = require('fs');
const path = 'C:\\Users\\Fayha Nazrin\\Desktop\\projects\\Upsaathi\\upsaathi_webapp\\src\\app\\(companion)\\cry-detection\\page.tsx';
let content = fs.readFileSync(path, 'utf8');

// Container
content = content.replace(/className="min-h-screen bg-slate-900 text-slate-100 pb-28"/, `style={{ position: "relative", minHeight: "100vh", backgroundColor: "#FAFAFA", paddingBottom: "100px" }}`);

// Header
content = content.replace(/<header className="sticky top-0 z-30 bg-slate-900\/90 backdrop-blur-md border-b border-slate-800 px-4 py-3">[\s\S]*?<\/header>/, 
`{/* Decorative Wave Background */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
          <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
          <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
        </svg>
      </div>

      <header style={{ position: "relative", zIndex: 1, padding: "110px 24px 20px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#555" }}>
              {t('cry.badge')}
            </span>
            <h1 style={{ margin: "2px 0 0", fontSize: "1.6rem", fontWeight: 800, color: "#111" }}>{t('cry.title')}</h1>
          </div>
          
          <div className="flex items-center gap-2">
            <span
              className={\`w-3 h-3 rounded-full \${
                isCryDetected
                  ? "bg-rose-500 animate-ping"
                  : isPlayingSound
                  ? "bg-amber-400 animate-pulse"
                  : "bg-emerald-400"
              }\`}
            />
            <span className="text-xs font-bold text-slate-700">
              {isCryDetected ? t('cry.distress') : isPlayingSound ? t('cry.soothing') : t('cry.guarding')}
            </span>
          </div>
        </div>
      </header>
      
      <div style={{ position: "relative", zIndex: 1, padding: "0 24px" }}>`);

// Main section needs adjusting to not use text-white
content = content.replace(/bg-gradient-to-br from-slate-800\/80 via-slate-900 to-indigo-950\/50 border-slate-700\/60/g, 'bg-white border-slate-200 shadow-sm');
content = content.replace(/text-white/g, 'text-slate-900');
content = content.replace(/text-slate-300/g, 'text-slate-600');
content = content.replace(/text-slate-400/g, 'text-slate-500');
content = content.replace(/bg-slate-800\/60 border border-slate-700\/80/g, 'bg-white border border-slate-200 shadow-sm');
content = content.replace(/bg-slate-800\/40 border-slate-700\/60 hover:bg-slate-800\/70 hover:border-slate-600/g, 'bg-white border-slate-200 hover:border-slate-300');
content = content.replace(/bg-slate-800\/90/g, 'bg-amber-50');

// Add closing div at the very end
content = content.replace(/<\/main>\n\s*<\/div>/, '</main>\n      </div>\n    </div>');

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed cry-detection');
