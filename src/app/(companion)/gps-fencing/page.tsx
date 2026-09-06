"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import "leaflet/dist/leaflet.css";
import {
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Bell,
  Volume2,
  Navigation,
  Sliders,
  Battery,
  Wifi,
  Compass,
  Play,
  RotateCcw,
  Footprints,
  Phone,
  Crosshair,
  Info,
  ChevronLeft
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  GeofenceConfig,
  TeddyGPSState,
  DEFAULT_GEOFENCE,
  calculateDistanceMeters,
  getGeofenceConfig,
  saveGeofenceConfig,
  playBreachSiren,
  playTeddyLocatorBuzzer,
  speakBreachAlert,
} from "@/utils/gpsTracking";

export default function GPSFencingPage() {
  const [config, setConfig] = useState<GeofenceConfig>(DEFAULT_GEOFENCE);
  const [teddyPos, setTeddyPos] = useState<{ lat: number; lng: number }>({
    lat: DEFAULT_GEOFENCE.centerLat + 0.0003, // slightly offset (~35m)
    lng: DEFAULT_GEOFENCE.centerLng + 0.0003,
  });

  const [distance, setDistance] = useState<number>(0);
  const [isBreached, setIsBreached] = useState<boolean>(false);
  const [isBuzzerActive, setIsBuzzerActive] = useState<boolean>(false);
  const [isSimulatingWalk, setIsSimulatingWalk] = useState<boolean>(false);
  const [lastBreachAlertTime, setLastBreachAlertTime] = useState<number>(0);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const circleLayerRef = useRef<any>(null);
  const teddyMarkerRef = useRef<any>(null);
  const homeMarkerRef = useRef<any>(null);
  const simulationTimerRef = useRef<any>(null);

  // Load saved geofence configuration
  useEffect(() => {
    const saved = getGeofenceConfig();
    setConfig(saved);
    setTeddyPos({
      lat: saved.centerLat + 0.0003,
      lng: saved.centerLng + 0.0003,
    });
  }, []);

  // Initialize Leaflet Map
  useEffect(() => {
    if (typeof window === "undefined" || !mapContainerRef.current) return;
    let L: any;

    const initMap = async () => {
      L = (await import("leaflet")).default;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
      }

      const map = L.map(mapContainerRef.current).setView(
        [config.centerLat, config.centerLng],
        16
      );
      mapInstanceRef.current = map;

      // Clean OpenStreetMap Tiles
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://openstreetmap.org">OSM</a>',
        maxZoom: 19,
      }).addTo(map);

      // Home Anchor Custom HTML Marker
      const homeIcon = L.divIcon({
        className: "custom-home-marker",
        html: `
          <div style="
            background: #4F46E5;
            color: #FFFFFF;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 18px;
            box-shadow: 0 4px 12px rgba(79, 70, 229, 0.4);
            border: 2px solid #FFFFFF;
          ">
            🏡
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const homeMarker = L.marker([config.centerLat, config.centerLng], {
        icon: homeIcon,
      })
        .addTo(map)
        .bindPopup("<b>Home Safe Anchor</b><br/>Safe zone center point");
      homeMarkerRef.current = homeMarker;

      // Geofence Circle Overlay
      const circle = L.circle([config.centerLat, config.centerLng], {
        radius: config.radiusMeters,
        color: "#10B981",
        fillColor: "#10B981",
        fillOpacity: 0.15,
        weight: 2,
      }).addTo(map);
      circleLayerRef.current = circle;

      // Teddy Bear Custom HTML Marker with Pulsing Beacon
      const teddyIcon = L.divIcon({
        className: "custom-teddy-marker",
        html: `
          <div style="position: relative; width: 44px; height: 44px;">
            <div style="
              position: absolute;
              top: 0; left: 0;
              width: 100%; height: 100%;
              border-radius: 50%;
              background: rgba(79, 70, 229, 0.3);
              animation: ripple 1.5s infinite ease-out;
            "></div>
            <div style="
              position: relative;
              background: #FFFFFF;
              width: 40px;
              height: 40px;
              margin: 2px;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 22px;
              box-shadow: 0 4px 14px rgba(0,0,0,0.25);
              border: 2.5px solid #4F46E5;
            ">
              🧸
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const teddyMarker = L.marker([teddyPos.lat, teddyPos.lng], {
        icon: teddyIcon,
      })
        .addTo(map)
        .bindPopup("<b>Aarav's Teddy Bear</b><br/>GPS Module Active");
      teddyMarkerRef.current = teddyMarker;

      // Tap on map to move Teddy position
      map.on("click", (e: any) => {
        setTeddyPos({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
    };

    initMap();

    return () => {
      if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [config.centerLat, config.centerLng]);

  // Calculate Distance and Geofence Breach on Position / Config change
  useEffect(() => {
    const dist = calculateDistanceMeters(
      config.centerLat,
      config.centerLng,
      teddyPos.lat,
      teddyPos.lng
    );
    setDistance(dist);

    const breached = config.isActive && dist > config.radiusMeters;
    setIsBreached(breached);

    // Update Teddy Marker Position
    if (teddyMarkerRef.current) {
      teddyMarkerRef.current.setLatLng([teddyPos.lat, teddyPos.lng]);
    }

    // Update Geofence Circle Styling based on breach
    if (circleLayerRef.current) {
      circleLayerRef.current.setRadius(config.radiusMeters);
      circleLayerRef.current.setLatLng([config.centerLat, config.centerLng]);

      if (breached) {
        circleLayerRef.current.setStyle({
          color: "#EF4444",
          fillColor: "#EF4444",
          fillOpacity: 0.28,
          weight: 3,
        });
      } else {
        circleLayerRef.current.setStyle({
          color: "#10B981",
          fillColor: "#10B981",
          fillOpacity: 0.15,
          weight: 2,
        });
      }
    }

    // Trigger Breach Alerts (Rate limited to once every 8 seconds)
    if (breached) {
      const now = Date.now();
      if (now - lastBreachAlertTime > 8000) {
        setLastBreachAlertTime(now);

        if (config.alertSoundEnabled) {
          playBreachSiren();
        }
        if (config.voiceAlertEnabled) {
          speakBreachAlert(
            `Warning! Teddy has crossed the safe boundary. Current distance: ${dist} meters.`
          );
        }
      }
    }
  }, [teddyPos, config]);

  // Radius Slider Change
  const handleRadiusChange = (newRadius: number) => {
    const updated = { ...config, radiusMeters: newRadius };
    setConfig(updated);
    saveGeofenceConfig(updated);
  };

  // Remote Teddy Buzzer Trigger
  const handleTriggerBuzzer = () => {
    setIsBuzzerActive(true);
    playTeddyLocatorBuzzer();
    setTimeout(() => setIsBuzzerActive(false), 2000);
  };

  // Simulation: Move Teddy Step by Step past perimeter
  const handleSimulateWalkOut = () => {
    if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
    setIsSimulatingWalk(true);

    let step = 0;
    simulationTimerRef.current = setInterval(() => {
      step++;
      setTeddyPos((prev) => ({
        lat: prev.lat + 0.00025, // moving northeast away from center
        lng: prev.lng + 0.00025,
      }));

      if (step >= 8) {
        clearInterval(simulationTimerRef.current);
        setIsSimulatingWalk(false);
      }
    }, 600);
  };

  // Simulation: Reset Teddy Back inside Home Zone
  const handleReturnHome = () => {
    if (simulationTimerRef.current) clearInterval(simulationTimerRef.current);
    setIsSimulatingWalk(false);
    setTeddyPos({
      lat: config.centerLat + 0.0002,
      lng: config.centerLng + 0.0002,
    });
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo([config.centerLat, config.centerLng]);
    }
  };

  // Use Real Device Location
  const handleUseRealLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const updated = {
          ...config,
          centerLat: latitude,
          centerLng: longitude,
        };
        setConfig(updated);
        saveGeofenceConfig(updated);
        setTeddyPos({ lat: latitude + 0.0001, lng: longitude + 0.0001 });

        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([latitude, longitude], 17);
        }
      },
      (err) => {
        alert("Unable to fetch location: " + err.message);
      }
    );
  };

  const googleMapsNavUrl = `https://www.google.com/maps/dir/?api=1&destination=${teddyPos.lat},${teddyPos.lng}`;

  const { t } = require("@/context/LanguageContext").useLanguage();
  const router = useRouter();
  const distanceFormatted = (distance / 1000).toFixed(2);
  const progressPercentage = Math.min((distance / config.radiusMeters) * 100, 100);

  return (
    <div style={{ position: "relative", minHeight: "100dvh", backgroundColor: "#F7F8FA", overflow: "hidden" }}>
      {/* Leaflet Map DOM Container (Background) */}
      <div
        ref={mapContainerRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100dvh",
          zIndex: 0,
        }}
      />

      {/* Floating Back Button */}
      <button
        onClick={() => router.back()}
        style={{
          position: "absolute",
          top: "50px",
          left: "24px",
          width: "44px",
          height: "44px",
          borderRadius: "50%",
          backgroundColor: "#FFFFFF",
          boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          border: "none",
          cursor: "pointer",
          zIndex: 10,
        }}
      >
        <ChevronLeft size={24} color="#333" />
      </button>

      {/* Yellow Distance Overlay */}
      <div
        style={{
          position: "absolute",
          bottom: "45%",
          left: "24px",
          backgroundColor: "#FACC15",
          padding: "12px 20px",
          borderRadius: "20px",
          boxShadow: "0 8px 24px rgba(250, 204, 21, 0.4)",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          gap: "4px"
        }}
      >
        <span style={{ fontSize: "1.2rem", fontWeight: 800, color: "#111" }}>{distanceFormatted}</span>
        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "#333", paddingTop: "4px" }}>Km</span>
      </div>

      {/* Bottom Sheet Container */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: "100%",
          height: "auto",
          backgroundColor: "#FFFFFF",
          borderRadius: "40px 40px 0 0",
          padding: "32px 24px 100px 24px",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          gap: "24px",
          boxShadow: "0 -8px 24px rgba(0,0,0,0.04)"
        }}
      >
        {/* Dark Status Card */}
        <div
          style={{
            backgroundColor: "#171717",
            borderRadius: "32px",
            padding: "24px",
            display: "flex",
            alignItems: "center",
            gap: "16px",
            color: "#FFFFFF"
          }}
        >
          <div style={{ padding: "12px", backgroundColor: "rgba(255,255,255,0.1)", borderRadius: "20px" }}>
            {isBreached ? <ShieldAlert size={32} color="#FCA5A5" /> : <ShieldCheck size={32} color="#FFFFFF" />}
          </div>
          
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "4px" }}>
              {isBreached ? "Geofence Breached" : "Safe Zone Active"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "#A3A3A3", marginBottom: "10px" }}>
              <span style={{ fontWeight: 700, color: "#FFF" }}>{config.radiusMeters}</span> meters limit
            </div>
            {/* Radius Setting Progress Bar Slider */}
            <div style={{ position: "relative", height: "4px", backgroundColor: "#333", borderRadius: "2px" }}>
              {/* Visual fill based on radius / 1000m max */}
              <div style={{ 
                height: "100%", 
                width: `${(config.radiusMeters / 1000) * 100}%`, 
                backgroundColor: isBreached ? "#EF4444" : "#10B981",
                borderRadius: "2px",
                transition: "width 0.1s ease, background-color 0.3s ease",
                pointerEvents: "none",
                position: "relative"
              }}>
                <div style={{
                  position: "absolute",
                  right: "-6px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: "12px",
                  height: "12px",
                  backgroundColor: "#FFFFFF",
                  borderRadius: "50%",
                  boxShadow: "0 2px 4px rgba(0,0,0,0.2)"
                }} />
              </div>
              
              {/* Invisible slider input overlay */}
              <input 
                type="range"
                min="50"
                max="1000"
                step="25"
                value={config.radiusMeters}
                onChange={(e) => handleRadiusChange(Number(e.target.value))}
                style={{
                  position: "absolute",
                  top: "-10px", 
                  left: 0,
                  width: "100%",
                  height: "24px",
                  opacity: 0,
                  cursor: "pointer"
                }}
              />
            </div>
          </div>
        </div>


      </div>
    </div>
  );
}
