"use client";

import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { Camera, Volume2, ArrowLeft, RefreshCw, PlusCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { HandKNNClassifier, LandmarkArray } from "@/utils/knn";

export default function SignToSpeechPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [recognizedText, setRecognizedText] = useState("Waiting for gesture...");
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Training State
  const [mode, setMode] = useState<'translate' | 'train'>('translate');
  const [trainWord, setTrainWord] = useState('');
  const [customLabels, setCustomLabels] = useState<string[]>([]);
  const [sampleCount, setSampleCount] = useState(0);

  // Refs for requestAnimationFrame closure
  const knnRef = useRef<HandKNNClassifier | null>(null);
  const modeRef = useRef<'translate' | 'train'>('translate');
  const labelRef = useRef<string>('');
  const captureNextFrameRef = useRef<boolean>(false);
  const lastSpokenRef = useRef<{ text: string, time: number }>({ text: '', time: 0 });

  useEffect(() => {
    knnRef.current = new HandKNNClassifier();
    setCustomLabels(knnRef.current.getLabels());
  }, []);

  // Sync state to refs for the animation loop
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    labelRef.current = trainWord;
    if (knnRef.current && trainWord) {
      setSampleCount(knnRef.current.getExampleCount(trainWord));
    } else {
      setSampleCount(0);
    }
  }, [trainWord]);

  useEffect(() => {
    let handLandmarker: HandLandmarker;
    let animationFrameId: number;
    let lastVideoTime = -1;

    const initializeMediaPipe = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
        });
        
        setIsModelLoaded(true);
        startCamera();
      } catch (error) {
        console.error("Error loading MediaPipe model:", error);
      }
    };

    const startCamera = async () => {
      if (videoRef.current) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user" },
          });
          videoRef.current.srcObject = stream;
          videoRef.current.addEventListener("loadeddata", predictWebcam);
        } catch (err) {
          console.error("Error accessing camera:", err);
        }
      }
    };

    const predictWebcam = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !handLandmarker || !knnRef.current) return;

      const canvasCtx = canvas.getContext("2d");
      if (!canvasCtx) return;

      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        
        const startTimeMs = performance.now();
        const results = handLandmarker.detectForVideo(video, startTimeMs);

        canvasCtx.save();
        canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
        
        if (results.landmarks && results.landmarks.length > 0) {
          const landmarks = results.landmarks[0] as LandmarkArray;

          for (const landmark of landmarks) {
            const x = landmark.x * canvas.width;
            const y = landmark.y * canvas.height;
            canvasCtx.beginPath();
            canvasCtx.arc(x, y, 4, 0, 2 * Math.PI);
            canvasCtx.fillStyle = modeRef.current === 'train' ? "#F59E0B" : "#10B981";
            canvasCtx.fill();
          }

          if (modeRef.current === 'train') {
            if (captureNextFrameRef.current) {
              captureNextFrameRef.current = false;
              knnRef.current.addExample(landmarks, labelRef.current);
              
              // We need to update state safely from outside the react lifecycle, 
              // but since we are in requestAnimationFrame, doing it too often can cause lag.
              // For a simple capture, doing it once per button click is fine.
            }
          } else {
            // Translate Mode
            const result = knnRef.current.predict(landmarks, 5, 0.4); // k=5, threshold=0.4
            if (result.label) {
              setRecognizedText(result.label);
              
              // Auto-speak logic
              const now = Date.now();
              if (lastSpokenRef.current.text !== result.label || (now - lastSpokenRef.current.time) > 3000) {
                lastSpokenRef.current = { text: result.label, time: now };
                if ("speechSynthesis" in window) {
                   // Using window.speechSynthesis directly inside the loop to avoid closure issues with state
                   const utterance = new SpeechSynthesisUtterance(result.label);
                   window.speechSynthesis.speak(utterance);
                }
              }

            } else {
              setRecognizedText("...");
            }
          }
        } else {
           if (modeRef.current !== 'train') setRecognizedText("...");
        }
        canvasCtx.restore();
      }
      
      animationFrameId = requestAnimationFrame(predictWebcam);
    };

    initializeMediaPipe();

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (handLandmarker) handLandmarker.close();
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  const speakText = () => {
    if (!("speechSynthesis" in window) || recognizedText === "Waiting for gesture..." || recognizedText === "...") return;
    
    setIsSpeaking(true);
    // Update ref so auto-speak doesn't immediately repeat what we manually clicked
    lastSpokenRef.current = { text: recognizedText, time: Date.now() };
    
    const utterance = new SpeechSynthesisUtterance(recognizedText);
    utterance.onend = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const handleCapture = () => {
    if (!trainWord.trim()) return;
    captureNextFrameRef.current = true;
    // Optimistically update count
    setSampleCount(prev => prev + 1);
    if (knnRef.current && !customLabels.includes(trainWord.trim())) {
        setCustomLabels(knnRef.current.getLabels());
    }
  };

  const clearSigns = () => {
    if (knnRef.current) {
      knnRef.current.clearAll();
      setCustomLabels([]);
      setSampleCount(0);
    }
  };

  const { t } = require("@/context/LanguageContext").useLanguage();

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Top Bar */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "20px", display: "flex", justifyContent: "space-between", zIndex: 10, background: "linear-gradient(to bottom, rgba(0,0,0,0.7), transparent)" }}>
        <Link href="/" style={{ color: "white", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}>
          <ArrowLeft size={24} />
          <span style={{ fontWeight: 600 }}>{t('nav.back')}</span>
        </Link>
        
        <Link href="/teddy-sign" style={{ color: "white", textDecoration: "none", display: "flex", alignItems: "center", gap: "6px", background: "rgba(0,0,0,0.5)", borderRadius: "20px", padding: "6px 12px", fontSize: "0.875rem", fontWeight: 600 }}>
          <Camera size={16} /> Teddy camera
        </Link>

        {/* Mode Toggle */}
        <div style={{ display: "flex", background: "rgba(0,0,0,0.5)", borderRadius: "20px", padding: "4px" }}>
          <button 
            onClick={() => setMode('translate')}
            style={{ padding: "6px 12px", borderRadius: "16px", border: "none", background: mode === 'translate' ? "#4F46E5" : "transparent", color: "white", cursor: "pointer", fontSize: "0.875rem", fontWeight: 600 }}
          >
            Translate
          </button>
          <button 
            onClick={() => setMode('train')}
            style={{ padding: "6px 12px", borderRadius: "16px", border: "none", background: mode === 'train' ? "#F59E0B" : "transparent", color: "white", cursor: "pointer", fontSize: "0.875rem", fontWeight: 600 }}
          >
            Train
          </button>
        </div>
      </div>

      {/* Camera View */}
      <div style={{ flex: 1, position: "relative", backgroundColor: "#111" }}>
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }} 
        />
        <canvas 
          ref={canvasRef} 
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)", pointerEvents: "none" }} 
        />
        
        {!isModelLoaded && (
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
            <Camera size={48} color="#64748B" />
            <p style={{ color: "#94A3B8" }}>Initializing AI Camera...</p>
          </div>
        )}
      </div>

      {/* Bottom Panel */}
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "24px", backgroundColor: "#1E293B", borderTopLeftRadius: "24px", borderTopRightRadius: "24px" }}>
        
        {mode === 'translate' ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <p style={{ fontSize: "0.875rem", color: "#94A3B8", margin: 0, textTransform: "uppercase", letterSpacing: "1px" }}>Recognized Sign</p>
              <span style={{ fontSize: "0.75rem", color: "#64748B" }}>{customLabels.length} custom signs loaded</span>
            </div>
            
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: "2rem", margin: 0, fontWeight: 700, color: "white" }}>{recognizedText}</h2>
              <button 
                onClick={speakText}
                disabled={isSpeaking || recognizedText === "Waiting for gesture..." || recognizedText === "..."}
                style={{ 
                  width: "56px", height: "56px", borderRadius: "50%", 
                  backgroundColor: isSpeaking ? "#4338CA" : "#4F46E5", 
                  border: "none", color: "white", 
                  display: "flex", justifyContent: "center", alignItems: "center",
                  cursor: "pointer", transition: "transform 0.2s",
                  opacity: (recognizedText === "Waiting for gesture..." || recognizedText === "...") ? 0.5 : 1
                }}
              >
                <Volume2 size={24} />
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <p style={{ fontSize: "0.875rem", color: "#F59E0B", margin: 0, fontWeight: 600 }}>Train Custom Gesture</p>
            
            <input 
              type="text" 
              placeholder="Enter word (e.g., Water)" 
              value={trainWord}
              onChange={(e) => setTrainWord(e.target.value)}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "12px", border: "1px solid #334155", backgroundColor: "#0F172A", color: "white", fontSize: "1rem" }}
            />
            
            <div style={{ display: "flex", gap: "12px" }}>
              <button 
                onClick={handleCapture}
                disabled={!trainWord.trim()}
                style={{ flex: 1, padding: "12px", borderRadius: "12px", border: "none", backgroundColor: "#F59E0B", color: "white", fontWeight: 600, display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", opacity: !trainWord.trim() ? 0.5 : 1, cursor: "pointer" }}
              >
                <PlusCircle size={20} />
                Capture Frame ({sampleCount})
              </button>
              
              <button 
                onClick={clearSigns}
                style={{ padding: "12px", borderRadius: "12px", border: "1px solid #EF4444", backgroundColor: "transparent", color: "#EF4444", display: "flex", justifyContent: "center", alignItems: "center", cursor: "pointer" }}
                title="Clear all trained signs"
              >
                <Trash2 size={20} />
              </button>
            </div>
            
            <p style={{ fontSize: "0.75rem", color: "#64748B", margin: 0, textAlign: "center" }}>
              Make the gesture and click capture ~10 times for best results.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
