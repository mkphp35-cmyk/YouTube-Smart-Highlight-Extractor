export interface HighlightScores {
  informationDensity: number;
  emotionalImpact: number;
  viewerEngagement: number;
  visualSignificance: number;
  storyContribution: number;
  overallScore: number;
}

export interface TimelineSegment {
  startTime: string;
  endTime: string;
  startSeconds: number;
  endSeconds: number;
  title: string;
  description: string;
  reason: string;
  scores: HighlightScores;
}

export interface RankedHighlight {
  rank: number;
  timestamp: string;
  startSeconds: number;
  importanceScore: number;
  summary: string;
}

export interface ViewingPlanSegment {
  segmentNumber: number;
  timestamp: string;
  startSeconds: number;
  endSeconds: number;
  duration: string;
  whyWatch: string;
}

export interface KeyTakeaways {
  mainIdeas: string[];
  lessonsLearned: string[];
  criticalConclusions: string[];
  actionableInsights: string[];
}

export interface VideoAnalysisResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  executiveSummary: string[];
  timeline: TimelineSegment[];
  top10Highlights: RankedHighlight[];
  condensedViewingPlan: ViewingPlanSegment[];
  keyTakeaways: KeyTakeaways;
}

export interface HistoryItem {
  id: string; // videoId
  title: string;
  channel: string;
  analyzedAt: string;
  result: VideoAnalysisResult;
}
