const fs = require('fs');
const path = 'C:\\Users\\Fayha Nazrin\\Desktop\\projects\\Upsaathi\\upsaathi_webapp\\src\\app\\(companion)\\speech-therapy\\page.tsx';
let content = fs.readFileSync(path, 'utf8');

// Container
content = content.replace(/<div style={{ position: "relative", minHeight: "100%", paddingBottom: "24px" }}>/, `<div style={{ position: "relative", minHeight: "100vh", backgroundColor: "#FAFAFA", paddingBottom: "100px" }}>`);

// Header
content = content.replace(/<header style={{ marginBottom: "16px" }}>[\s\S]*?<\/header>/, 
`{/* Decorative Wave Background */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
          <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
          <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
        </svg>
      </div>

      <header style={{ position: "relative", zIndex: 1, padding: "110px 24px 20px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#555", marginBottom: "4px" }}>
          <Volume2 size={20} />
          <span style={{ fontSize: "0.8rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {t('speech.title') || "Speech Therapy"}
          </span>
        </div>
        <h1 style={{ margin: "0", fontSize: "1.8rem", fontWeight: 800, color: "#111" }}>{t('speech.title') || "Speech Therapy"}</h1>
      </header>`);

content = content.replace(/{\/\* Module Tabs \*\/}/, `<div style={{ position: "relative", zIndex: 1, padding: "0 24px" }}>
      {/* Module Tabs */}`);

content = content.replace(/<\/div>$/, '</div>\n    </div>');

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed speech therapy');
