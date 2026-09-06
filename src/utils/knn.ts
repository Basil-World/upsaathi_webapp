// src/utils/knn.ts

export type Point3D = { x: number; y: number; z: number };
export type LandmarkArray = Point3D[];

export interface KNNExample {
  label: string;
  features: number[];
}

export class HandKNNClassifier {
  private examples: KNNExample[] = [];

  constructor() {
    this.loadFromStorage();
  }

  // Normalizes landmarks by translating the wrist to (0,0,0) and scaling the hand size to 1.
  public normalizeLandmarks(landmarks: LandmarkArray): number[] {
    if (landmarks.length === 0) return [];

    const wrist = landmarks[0];
    
    // Translation
    const translated = landmarks.map(lm => ({
      x: lm.x - wrist.x,
      y: lm.y - wrist.y,
      z: lm.z - wrist.z
    }));

    // Find max distance to scale down
    let maxDist = 0;
    for (const lm of translated) {
      const dist = Math.sqrt(lm.x * lm.x + lm.y * lm.y + lm.z * lm.z);
      if (dist > maxDist) maxDist = dist;
    }

    if (maxDist === 0) maxDist = 1; // avoid division by zero

    // Flatten and scale
    const features: number[] = [];
    for (const lm of translated) {
      features.push(lm.x / maxDist);
      features.push(lm.y / maxDist);
      features.push(lm.z / maxDist);
    }

    return features;
  }

  public addExample(landmarks: LandmarkArray, label: string) {
    const features = this.normalizeLandmarks(landmarks);
    if (features.length === 0) return;

    this.examples.push({ label, features });
    this.saveToStorage();
  }

  public predict(landmarks: LandmarkArray, k: number = 3, distanceThreshold: number = 0.5): { label: string | null, confidence: number } {
    if (this.examples.length === 0) {
      return { label: null, confidence: 0 };
    }

    const features = this.normalizeLandmarks(landmarks);
    if (features.length === 0) return { label: null, confidence: 0 };

    // Calculate Euclidean distances
    const distances = this.examples.map(ex => {
      let sum = 0;
      for (let i = 0; i < features.length; i++) {
        const diff = ex.features[i] - features[i];
        sum += diff * diff;
      }
      return { label: ex.label, distance: Math.sqrt(sum) };
    });

    // Sort by distance (closest first)
    distances.sort((a, b) => a.distance - b.distance);

    // If the closest one is too far, it's not a recognized sign
    if (distances[0].distance > distanceThreshold) {
      return { label: null, confidence: 0 };
    }

    // Get top K
    const topK = distances.slice(0, Math.min(k, distances.length));

    // Count frequencies
    const counts: Record<string, number> = {};
    for (const d of topK) {
      counts[d.label] = (counts[d.label] || 0) + 1;
    }

    // Find the most frequent label in top K
    let bestLabel: string | null = null;
    let maxCount = -1;
    for (const label in counts) {
      if (counts[label] > maxCount) {
        maxCount = counts[label];
        bestLabel = label;
      }
    }

    return { label: bestLabel, confidence: maxCount / topK.length };
  }

  public getLabels(): string[] {
    const labels = new Set(this.examples.map(ex => ex.label));
    return Array.from(labels);
  }
  
  public getExampleCount(label: string): number {
    return this.examples.filter(ex => ex.label === label).length;
  }

  public clearAll() {
    this.examples = [];
    this.saveToStorage();
  }

  private saveToStorage() {
    try {
      localStorage.setItem('upsaathi_custom_signs', JSON.stringify(this.examples));
    } catch (e) {
      console.warn("Could not save to localStorage", e);
    }
  }

  private loadFromStorage() {
    try {
      const data = localStorage.getItem('upsaathi_custom_signs');
      if (data) {
        this.examples = JSON.parse(data);
      }
    } catch (e) {
      console.warn("Could not load from localStorage", e);
    }
  }
}
