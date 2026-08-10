import React, { createContext, useContext, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../app/_layout';

export interface LandingZone {
  id: string;
  name: string;
  type: 'safe' | 'moderate' | 'hazard';
  confidence: number;
  x: number;
  y: number;
  radius: number;
}

export interface AnalysisResult {
  safetyScore: number;
  landingConfidence: number;
  hazardLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  craterCount: number;
  rockDensity: number;
  averageSlope: number;
  terrainRoughness: number;
  dustLevel: number;
  recommendedZone: string;
  zones: LandingZone[];
  hazardRegion?: { x: number; y: number; radius: number };
  rockRegion?: { x: number; y: number; radius: number };
}

export interface RouteInfo {
  id: string;
  name: string;
  description: string;
  distanceKm: string;
  estimatedTime: string;
  difficulty: 'LOW' | 'MODERATE' | 'HIGH';
  riskScore: number;
  path: { x: number; y: number }[];
}

export interface MissionReport {
  missionId: string;
  timestamp: string;
  missionSummary: string;
  detectedHazards: string[];
  landingRecommendation: string;
  estimatedRisk: string;
  aiExplanation: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning_details?: any;
  timestamp: Date;
}

export interface RecentAnalysis {
  id: string;
  timestamp: string;
  safetyScore: number;
  recommendedZone: string;
  imageUri?: string;
}

interface MissionContextType {
  imageUri: string | null;
  imageBase64: string | null;
  analysisResult: AnalysisResult | null;
  targetPin: { x: number; y: number } | null;
  routes: RouteInfo[] | null;
  recommendedRouteId: string | null;
  report: MissionReport | null;
  recentAnalyses: RecentAnalysis[];
  chatMessages: ChatMessage[];
  isAnalyzing: boolean;
  isChatLoading: boolean;
  error: string | null;
  setError: (err: string | null) => void;
  setImage: (uri: string, base64: string) => void;
  runAnalysis: () => Promise<void>;
  setTargetPin: (pin: { x: number; y: number } | null) => void;
  fetchRoutes: (x: number, y: number) => Promise<void>;
  sendChatMessage: (content: string) => Promise<void>;
  generateReport: () => Promise<MissionReport | null>;
  clearAnalysis: () => void;
  loadRecentAnalyses: () => Promise<void>;
}

const MissionContext = createContext<MissionContextType | null>(null);

// BASE_URL is imported from _layout.tsx
export function MissionProvider({ children }: { children: React.ReactNode }) {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [targetPin, setTargetPin] = useState<{ x: number; y: number } | null>(null);
  const [routes, setRoutes] = useState<RouteInfo[] | null>(null);
  const [recommendedRouteId, setRecommendedRouteId] = useState<string | null>(null);
  const [report, setReport] = useState<MissionReport | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<RecentAnalysis[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setImage = useCallback((uri: string, base64: string) => {
    setImageUri(uri);
    setImageBase64(base64);
    setAnalysisResult(null);
    setTargetPin(null);
    setRoutes(null);
    setRecommendedRouteId(null);
    setReport(null);
    setChatMessages([]);
    setError(null);
  }, []);

  const handleSetTargetPin = useCallback((pin: { x: number; y: number } | null) => {
    setTargetPin(pin);
    setRoutes(null);
    setRecommendedRouteId(null);
  }, []);

  const runAnalysis = useCallback(async () => {
    if (!imageBase64) return;
    setIsAnalyzing(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/analyse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, filename: 'lunar_image.jpg' }),
      });
      
      if (!response.ok) {
        let errorMsg = `Server error: ${response.status}`;
        try {
          const errData = await response.json();
          if (errData.error) errorMsg = errData.error;
        } catch {}
        throw new Error(errorMsg);
      }

      const result: AnalysisResult = await response.json();
      setAnalysisResult(result);

      const recent: RecentAnalysis = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
        timestamp: new Date().toISOString(),
        safetyScore: result.safetyScore,
        recommendedZone: result.recommendedZone,
        imageUri: imageUri ?? undefined,
      };
      const updatedRecent = [recent, ...recentAnalyses.slice(0, 4)];
      setRecentAnalyses(updatedRecent);
      await AsyncStorage.setItem('lunavision_recent', JSON.stringify(updatedRecent));
    } catch (err: any) {
      setError(`Analysis failed: ${err.message ?? 'Unknown error'}`);
      throw err;
    } finally {
      setIsAnalyzing(false);
    }
  }, [imageBase64, imageUri, recentAnalyses]);

  const fetchRoutes = useCallback(async (x: number, y: number) => {
    if (!analysisResult) return;
    try {
      const response = await fetch(`${BASE_URL}/api/routes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetX: x, targetY: y, analysis: analysisResult }),
      });
      if (!response.ok) throw new Error('Failed to fetch routes');
      const data = await response.json();
      setRoutes(data.routes);
      setRecommendedRouteId(data.recommendedRouteId);
    } catch (err) {
      setError('Failed to generate route recommendations.');
    }
  }, [analysisResult]);

  const sendChatMessage = useCallback(async (content: string) => {
    const userMsg: ChatMessage = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
      role: 'user',
      content,
      timestamp: new Date(),
    };
    setChatMessages(prev => [...prev, userMsg]);
    setIsChatLoading(true);

    const context = analysisResult
      ? `Safety Score: ${analysisResult.safetyScore.toFixed(1)}%, Confidence: ${analysisResult.landingConfidence.toFixed(1)}%, Hazard Level: ${analysisResult.hazardLevel}, Craters: ${analysisResult.craterCount}, Rock Density: ${(analysisResult.rockDensity * 100).toFixed(1)}%, Slope: ${analysisResult.averageSlope.toFixed(1)}°, Recommended Zone: ${analysisResult.recommendedZone}`
      : '';

    const capturedMessages = [...chatMessages, userMsg].map(m => ({
      role: m.role,
      content: m.content,
      ...(m.reasoning_details ? { reasoning_details: m.reasoning_details } : {})
    }));

    try {
      const response = await fetch(`${BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: capturedMessages, context }),
      });
      const data = await response.json();
      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString() + Math.random().toString(36).substr(2, 5),
        role: 'assistant',
        content: data.message ?? 'No response received.',
        reasoning_details: data.reasoning_details,
        timestamp: new Date(),
      };
      setChatMessages(prev => [...prev, assistantMsg]);
    } catch {
      const errMsg: ChatMessage = {
        id: (Date.now() + 1).toString() + Math.random().toString(36).substr(2, 5),
        role: 'assistant',
        content: 'Connection error. Please check your network and retry.',
        timestamp: new Date(),
      };
      setChatMessages(prev => [...prev, errMsg]);
    } finally {
      setIsChatLoading(false);
    }
  }, [chatMessages, analysisResult]);

  const generateReport = useCallback(async (): Promise<MissionReport | null> => {
    if (!analysisResult) return null;
    try {
      const payload = {
        ...analysisResult,
        targetPin,
        selectedRoute: routes?.find(r => r.id === recommendedRouteId)
      };
      const response = await fetch(`${BASE_URL}/api/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data: MissionReport = await response.json();
      setReport(data);
      return data;
    } catch {
      return null;
    }
  }, [analysisResult]);

  const clearAnalysis = useCallback(() => {
    setImageUri(null);
    setImageBase64(null);
    setAnalysisResult(null);
    setTargetPin(null);
    setRoutes(null);
    setRecommendedRouteId(null);
    setReport(null);
    setChatMessages([]);
  }, []);

  const loadRecentAnalyses = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem('lunavision_recent');
      if (raw) setRecentAnalyses(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  return (
    <MissionContext.Provider
      value={{
        imageUri, imageBase64, analysisResult, targetPin, routes, recommendedRouteId, report, recentAnalyses,
        chatMessages, isAnalyzing, isChatLoading, error, setError,
        setImage, runAnalysis, setTargetPin: handleSetTargetPin, fetchRoutes, sendChatMessage, generateReport,
        clearAnalysis, loadRecentAnalyses,
      }}
    >
      {children}
    </MissionContext.Provider>
  );
}

export function useMission() {
  const ctx = useContext(MissionContext);
  if (!ctx) throw new Error('useMission must be used within MissionProvider');
  return ctx;
}
