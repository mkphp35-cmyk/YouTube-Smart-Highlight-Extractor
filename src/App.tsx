import React, { useState, useEffect, useRef } from "react";
import { 
  Youtube, 
  Sparkles, 
  Compass, 
  Award, 
  Clock, 
  MapPin, 
  BookOpen, 
  Lightbulb, 
  ChevronRight, 
  Share2, 
  Library, 
  Play, 
  Repeat, 
  Trash2, 
  Plus, 
  Globe, 
  FileText, 
  TrendingUp, 
  CheckCircle, 
  ArrowRight, 
  ExternalLink,
  ChevronDown,
  Info
} from "lucide-react";
import { DEMO_VIDEO } from "./data";
import { VideoAnalysisResult, TimelineSegment, HistoryItem } from "./types";

export default function App() {
  const [url, setUrl] = useState("");
  const [customTranscript, setCustomTranscript] = useState("");
  const [description, setDescription] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  // History & Workspace state
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [activeResult, setActiveResult] = useState<VideoAnalysisResult>(DEMO_VIDEO);
  const [activeTab, setActiveTab] = useState<"timeline" | "top10" | "viewingPlan" | "takeaways">("timeline");

  // Player state
  const [playerStartSeconds, setPlayerStartSeconds] = useState<number | null>(null);
  const [playerEndSeconds, setPlayerEndSeconds] = useState<number | null>(null);
  const [playerTriggerKey, setPlayerTriggerKey] = useState(0);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number | null>(0);
  const [hoveredTimelineIndex, setHoveredTimelineIndex] = useState<number | null>(null);

  // Load history from local storage on mount
  useEffect(() => {
    const stored = localStorage.getItem("yt_extractor_history");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setHistory(parsed);
          // Set the first analyzed video as active if available, otherwise fallback to DEMO
          setActiveResult(parsed[0].result);
        }
      } catch (e) {
        console.error("Failed to parse history:", e);
      }
    }
  }, []);

  // Save history helper
  const saveToHistory = (result: VideoAnalysisResult) => {
    const newItem: HistoryItem = {
      id: result.videoId,
      title: result.title,
      channel: result.channel,
      analyzedAt: new Date().toLocaleString(),
      result: result
    };

    const updated = [newItem, ...history.filter(item => item.id !== result.videoId)].slice(0, 50); // limit to last 50
    setHistory(updated);
    localStorage.setItem("yt_extractor_history", JSON.stringify(updated));
    setActiveResult(result);
  };

  // Delete history item
  const deleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = history.filter(item => item.id !== id);
    setHistory(updated);
    localStorage.setItem("yt_extractor_history", JSON.stringify(updated));
    if (activeResult?.videoId === id) {
      if (updated.length > 0) {
        setActiveResult(updated[0].result);
      } else {
        setActiveResult(DEMO_VIDEO);
      }
    }
  };

  // Perform full-stack analysis call
  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;

    setIsLoading(true);
    setApiError(null);
    setStatusMessage("Fetching video metadata and analyzing components...");

    try {
      // 1. Fetch metadata from oEmbed
      setStatusMessage("Extracting YouTube oEmbed descriptors...");
      const metaResponse = await fetch(`/api/youtube-meta?url=${encodeURIComponent(url)}`);
      if (!metaResponse.ok) {
        const err = await metaResponse.json();
        throw new Error(err.error || "Failed to extract YouTube metadata.");
      }
      const meta = await metaResponse.json();

      // 2. Perform deep Gemini analysis
      setStatusMessage("Initiating Gemini 3.5 deep-analysis model with Google Search grounding...");
      const analyzeResponse = await fetch("/api/analyze-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: meta.videoId,
          title: meta.title,
          author: meta.author,
          description: description || undefined,
          customTranscript: customTranscript || undefined
        })
      });

      if (!analyzeResponse.ok) {
        const err = await analyzeResponse.json();
        throw new Error(err.error || "Failed to request AI analysis review.");
      }

      const report: VideoAnalysisResult = await analyzeResponse.json();
      
      // Inject correct parsed videoId back for player routing
      report.videoId = meta.videoId;
      
      saveToHistory(report);
      
      // Reset inputs after success
      setUrl("");
      setCustomTranscript("");
      setDescription("");
      setShowAdvanced(false);
      setActiveTab("timeline");
      setActiveSegmentIndex(0);
      setPlayerStartSeconds(null);
      setPlayerEndSeconds(null);
    } catch (err: any) {
      console.error(err);
      setApiError(err.message || "An unresolved network or pipeline error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  // Load a historic or demo item
  const handleLoadVideo = (result: VideoAnalysisResult) => {
    setActiveResult(result);
    setActiveTab("timeline");
    setActiveSegmentIndex(0);
    setPlayerStartSeconds(null);
    setPlayerEndSeconds(null);
  };

  // Play custom segment helper
  const handlePlaySegment = (segment: TimelineSegment, index: number) => {
    setActiveSegmentIndex(index);
    setPlayerStartSeconds(segment.startSeconds);
    setPlayerEndSeconds(segment.endSeconds);
    setPlayerTriggerKey(prev => prev + 1); // trigger iframe replacement so it jumps and auto-plays
  };

  // Play plain viewing plan segment
  const handlePlayViewingPlan = (start: number, end: number, index: number) => {
    setPlayerStartSeconds(start);
    setPlayerEndSeconds(end);
    setPlayerTriggerKey(prev => prev + 1);
  };

  // Get responsive Youtube Sandboxed URL with start, end, and autoplay
  const getYoutubeEmbedUrl = (vId: string, start: number | null, end: number | null) => {
    let baseUrl = `https://www.youtube.com/embed/${vId}?enablejsapi=1&rel=0&autoplay=1`;
    if (start !== null) {
      baseUrl += `&start=${start}`;
    }
    if (end !== null) {
      baseUrl += `&end=${end}`;
    }
    return baseUrl;
  };

  // Format seconds to readable format
  const formatSeconds = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    
    const viewMins = mins < 10 && hrs > 0 ? `0${mins}` : mins;
    const viewSecs = secs < 10 ? `0${secs}` : secs;

    return hrs > 0 ? `${hrs}:${viewMins}:${viewSecs}` : `${viewMins}:${viewSecs}`;
  };

  // Calculate sum of durations for condensed viewing plan
  const calculateTotalViewingPlanDuration = () => {
    if (!activeResult) return "0 minutes";
    let sum = 0;
    activeResult.condensedViewingPlan.forEach(p => {
      const dur = p.endSeconds - p.startSeconds;
      if (dur > 0) sum += dur;
    });
    return `${Math.ceil(sum / 60)} minutes`;
  };

  // Export report as markdown download
  const handleExportMarkdown = () => {
    if (!activeResult) return;
    
    const content = `
# YouTube Smart Highlight Report
**Video Title:** ${activeResult.title}
**Creator/Channel:** ${activeResult.channel}
**Platform Link:** https://youtube.com/watch?v=${activeResult.videoId}
**Extract Date:** ${new Date().toLocaleDateString()}

---

## 1. Executive Summary
${activeResult.executiveSummary.join("\n\n")}

---

## 2. Chronicle Highlight Table
${activeResult.timeline.map(t => `
### ${t.title} (${t.startTime} → ${t.endTime})
* **Importance Score:** ${t.scores.overallScore}/100
* **Estimated Segment Clip:** [Play Segment](https://youtube.com/watch?v=${activeResult.videoId}&t=${t.startSeconds}s)
* **Description:** ${t.description}
* **Selection Importance Qualifier:** ${t.reason}
* **Scores Summary:** Information Density: ${t.scores.informationDensity}%, Emotional Impact: ${t.scores.emotionalImpact}%, Viewer Engagement: ${t.scores.viewerEngagement}%, Visual Significance: ${t.scores.visualSignificance}%, Narrative Contribution: ${t.scores.storyContribution}%
`).join("\n")}

---

## 3. Top Ranked Highlights
${activeResult.top10Highlights.map(t => `
**Rank #${t.rank}**
* **Timestamp:** ${t.timestamp}
* **Priority Rating:** ${t.importanceScore}/100
* **Outline:** ${t.summary}
`).join("\n")}

---

## 4. Recommended Condensed 10-Minute Viewing Plan
${activeResult.condensedViewingPlan.map(t => `
* **Segment ${t.segmentNumber}:** ${t.timestamp} (Duration: ${t.duration})
  * *Why Watch:* ${t.whyWatch}
  * *Direct Playhead Jump:* https://youtube.com/watch?v=${activeResult.videoId}&t=${t.startSeconds}s
`).join("\n")}

---

## 5. Structured Key Takeaways & Action items
### core Theories & Ideas
${activeResult.keyTakeaways.mainIdeas.map(i => `* ${i}`).join("\n")}

### Lessons Learned
${activeResult.keyTakeaways.lessonsLearned.map(l => `* ${l}`).join("\n")}

### Critical Conclusions
${activeResult.keyTakeaways.criticalConclusions.map(c => `* ${c}`).join("\n")}

### Actionable insights & Tactics
${activeResult.keyTakeaways.actionableInsights.map(a => `* ${a}`).join("\n")}

---
*Report generated automatically utilizing the YouTube Smart Highlight Extractor.*
`;

    const blob = new Blob([content], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${activeResult.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_highlights.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Build points coordinate array for the Custom SVG Timeline
  const timeline = activeResult?.timeline || [];
  const totalDurationSeconds = timeline.length > 0 ? timeline[timeline.length - 1].endSeconds : 1800; // default 30 min if error
  const maxScore = 100;

  // Generate SVG plotting points for custom Area Chart
  const svgWidth = 600;
  const svgHeight = 120;
  const borderPadding = 24;

  const getCoordinates = () => {
    if (timeline.length === 0) return [];
    return timeline.map((seg, idx) => {
      // Linear scaling from 0 -> totalDurationSeconds to coordinate spacing
      const fraction = seg.startSeconds / (totalDurationSeconds || 1);
      const x = borderPadding + fraction * (svgWidth - borderPadding * 2);
      // Invert Y axis: higher scores = closer to top (0 coordinates)
      const y = svgHeight - borderPadding - (seg.scores.overallScore / maxScore) * (svgHeight - borderPadding * 2 || 1);
      return { x, y, seg, index: idx };
    });
  };

  const coordinates = getCoordinates();
  const linePath = coordinates.length > 0 
    ? coordinates.map(c => `${c.x},${c.y}`).join(" ")
    : "";
  
  const areaPath = coordinates.length > 0
    ? `${coordinates[0].x},${svgHeight - borderPadding} ${linePath} ${coordinates[coordinates.length - 1].x},${svgHeight - borderPadding}`
    : "";

  return (
    <div className="min-h-screen bg-[#07080c] text-[#f1f5f9] flex flex-col selection:bg-amber-500 selection:text-black">
      
      {/* 1. Header Navigation Bar */}
      <header className="border-b border-white/5 bg-[#090b11]/85 backdrop-blur-md sticky top-0 z-50 px-4 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-amber-600 via-orange-500 to-amber-300 flex items-center justify-center shadow-lg shadow-orange-500/10">
              <Youtube className="h-5 w-5 text-black stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-lg font-display font-bold tracking-tight text-white">
                  YouTube Smart Highlight Extractor
                </h1>
                <span className="hidden md:inline-flex px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  AI Enterprise Beta
                </span>
              </div>
              <p className="text-xs text-gray-400">Professional cinematic video summaries & milestones</p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <div className="text-right hidden sm:block">
              <span className="text-gray-500">Workspace status: </span>
              <span className="text-emerald-400">● Core Node Ready</span>
            </div>
            <div className="h-8 w-px bg-white/5 hidden sm:block"></div>
            <div className="flex items-center gap-2">
              <span className="bg-white/5 text-gray-300 px-2.5 py-1.5 rounded-lg border border-white/5">
                Saved Projects: <strong className="text-white">{history.length}</strong>
              </span>
            </div>
          </div>

        </div>
      </header>

      {/* 2. Main Workstation Body Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col lg:flex-row gap-8">
        
        {/* Left Side: Projects Tray / Sidebar Panel (col-span-3 equivalent) */}
        <div className="w-full lg:w-80 flex flex-col gap-6 shrink-0">
          
          {/* Analyze control card */}
          <div className="bg-[#0f111a] rounded-2xl border border-white/5 p-5 flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm tracking-wide uppercase text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Analyze New Video
              </h2>
            </div>

            <form onSubmit={handleAnalyze} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-gray-400 font-medium">YouTube URL</label>
                <div className="relative">
                  <input
                    type="url"
                    id="youtube-url-input"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full bg-[#08090f] text-sm text-white placeholder-gray-500 rounded-xl px-3.5 py-3 border border-white/10 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50"
                    required
                  />
                  <div className="absolute right-3.5 top-3.5 text-gray-600">
                    <Youtube className="h-4 w-4" />
                  </div>
                </div>
              </div>

              {/* Advanced option trigger */}
              <div>
                <button
                  type="button"
                  id="advanced-toggle"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1.5 focus:outline-none"
                >
                  <ChevronDown className={`h-3 w-3 transform transition-transform duration-200 ${showAdvanced ? "rotate-180" : ""}`} />
                  {showAdvanced ? "Hide Advanced Calibration" : "Reveal Advanced Configuration"}
                </button>
              </div>

              {/* Advanced input fields */}
              {showAdvanced && (
                <div className="flex flex-col gap-4 pt-1 border-t border-white/5">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs text-gray-400 font-medium flex items-center gap-1">
                      Custom Transcript <span className="text-gray-600 text-[10px]">(Optional)</span>
                    </label>
                    <textarea
                      value={customTranscript}
                      onChange={(e) => setCustomTranscript(e.target.value)}
                      placeholder="Paste transcription or video text captures if available to dramatically improve accuracy..."
                      rows={3}
                      className="w-full bg-[#08090f] text-xs text-white placeholder-gray-600 rounded-xl px-3 py-2 border border-white/10 focus:outline-none focus:border-amber-500/50 font-mono"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs text-gray-400 font-medium flex items-center gap-1">
                      Short Video Description <span className="text-gray-600 text-[10px]">(Optional)</span>
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Paste chapter structures, outlines or timestamps..."
                      rows={2}
                      className="w-full bg-[#08090f] text-xs text-white placeholder-gray-600 rounded-xl px-3 py-2 border border-white/10 focus:outline-none focus:border-amber-500/50"
                    />
                  </div>
                </div>
              )}

              {apiError && (
                <div className="p-3 bg-red-950/40 border border-red-500/20 rounded-xl text-xs text-red-300">
                  {apiError}
                </div>
              )}

              <button
                type="submit"
                id="analyze-submit-btn"
                disabled={isLoading}
                className="w-full bg-gradient-to-r from-amber-600 via-orange-500 to-amber-500 text-black font-semibold text-xs py-3.5 rounded-xl hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-orange-500/10"
              >
                {isLoading ? (
                  <>
                    <span className="animate-spin rounded-full h-3 w-3 border-2 border-black border-t-transparent"></span>
                    <span>Analyzing Asset...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>Run AI Highlight Extraction</span>
                  </>
                )}
              </button>
            </form>

            {isLoading && (
              <div className="text-center p-2">
                <p className="text-[11px] font-mono text-gray-500 uppercase tracking-widest animate-pulse">
                  System Prompting Run
                </p>
                <p className="text-xs text-amber-400 font-medium mt-1">{statusMessage}</p>
                <div className="h-1 bg-white/5 rounded-full overflow-hidden mt-3">
                  <div className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full animate-[shimmer_1.5s_infinite] w-3/4"></div>
                </div>
              </div>
            )}
          </div>

          {/* History Projects List */}
          <div className="bg-[#0f111a] rounded-2xl border border-white/5 p-5 flex-1 flex flex-col gap-4">
            <h2 className="font-display font-semibold text-xs tracking-wider uppercase text-gray-400 flex items-center gap-2">
              <Library className="h-4 w-4 text-gray-500" />
              Project Library ({history.length})
            </h2>

            <div className="flex flex-col gap-2 overflow-y-auto max-h-[340px] pr-1">
              {/* Highlight DEMO video block */}
              <div 
                onClick={() => handleLoadVideo(DEMO_VIDEO)}
                className={`p-3 rounded-xl border transition-all cursor-pointer text-left flex flex-col gap-1.5 ${
                  activeResult?.videoId === DEMO_VIDEO.videoId 
                    ? "bg-amber-500/10 border-amber-500/30 shadow-md shadow-amber-500/5" 
                    : "bg-[#08090f]/60 border-white/5 hover:border-white/15"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" /> Sample Demo Video
                  </span>
                  <span className="text-[9px] font-mono text-gray-500">Built-in demo</span>
                </div>
                <h3 className="text-xs font-semibold text-white line-clamp-1 leading-tight">{DEMO_VIDEO.title}</h3>
                <div className="flex justify-between items-center text-[10px] text-gray-400">
                  <span>{DEMO_VIDEO.channel}</span>
                  <span className="font-mono bg-white/5 px-1.5 py-0.5 rounded text-gray-300">{DEMO_VIDEO.duration}</span>
                </div>
              </div>

              {/* User Historical Analyses mapping */}
              {history.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleLoadVideo(item.result)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer text-left flex flex-col gap-2 relative group ${
                    activeResult?.videoId === item.id 
                      ? "bg-amber-500/10 border-amber-500/30" 
                      : "bg-[#08090f]/60 border-white/5 hover:border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-mono text-gray-500">{item.analyzedAt}</span>
                    <button
                      onClick={(e) => deleteHistoryItem(item.id, e)}
                      className="text-gray-600 hover:text-red-400 p-1 rounded hover:bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Delete Project"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-white line-clamp-1">{item.title}</h3>
                    <p className="text-[10px] text-gray-400 mt-0.5">{item.channel}</p>
                  </div>
                  <div className="flex justify-between items-center text-[9px] text-gray-400">
                    <span className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300 font-mono">ID: {item.id}</span>
                    <span className="font-mono">{item.result.duration}</span>
                  </div>
                </div>
              ))}

              {history.length === 0 && (
                <div className="text-center py-6 border border-dashed border-white/5 rounded-xl">
                  <p className="text-[11px] text-gray-500">Your custom Extractions will be saved here in local storage.</p>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Right Side: Detailed Workspace Console (col-span-9 equivalent) */}
        <div className="flex-1 flex flex-col gap-6">

          {/* Video Player + Stats Header */}
          {activeResult && (
            <div className="bg-[#0f111a] rounded-2xl border border-white/5 p-5 flex flex-col gap-5">
              
              {/* Creator details and Export panel */}
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-white/5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs uppercase tracking-wider font-mono bg-white/5 border border-white/5 px-2 py-0.5 rounded text-gray-300 font-medium">
                      Active Workspace
                    </span>
                    <span className="text-xs text-gray-500">•</span>
                    <span className="text-xs font-mono text-amber-400 font-semibold">{activeResult.duration} duration</span>
                  </div>
                  <h2 id="active-video-title" className="text-lg sm:text-xl font-display font-bold text-white mt-1 leading-tight select-text">
                    {activeResult.title}
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">Publisher/Channel: <strong className="text-gray-300">{activeResult.channel}</strong></p>
                </div>

                <div className="flex items-center gap-2 pt-2 md:pt-0 self-stretch sm:self-auto shrink-0">
                  <button
                    onClick={handleExportMarkdown}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 hover:text-white text-gray-300 border border-white/10 px-3.5 py-2 rounded-xl text-xs font-medium transition-all"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Export Markdown Report</span>
                  </button>

                  <a
                    href={`https://youtube.com/watch?v=${activeResult.videoId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center p-2 text-gray-400 hover:text-white rounded-xl border border-white/10 hover:bg-white/5"
                    title="Watch original YouTube video in new tab"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>

              {/* Player Grid: Split Layout */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                
                {/* Embed player column */}
                <div className="md:col-span-7 flex flex-col gap-4">
                  
                  {/* YouTube Iframe Sandbox container */}
                  <div className="relative aspect-video rounded-xl overflow-hidden shadow-2xl border border-white/10 bg-black">
                    <iframe
                      key={`${activeResult.videoId}-${playerStartSeconds}-${playerEndSeconds}-${playerTriggerKey}`}
                      className="absolute inset-0 w-full h-full"
                      src={getYoutubeEmbedUrl(activeResult.videoId, playerStartSeconds, playerEndSeconds)}
                      title={activeResult.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    ></iframe>
                  </div>

                  {/* Active Loop info indicator bar & controls */}
                  <div className="flex items-center justify-between bg-black/40 border border-white/5 px-3.5 py-2.5 rounded-xl text-xs font-mono">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse"></span>
                      <span className="text-gray-400">Playhead Bounds:</span>
                      <span className="text-white font-semibold">
                        {playerStartSeconds !== null ? formatSeconds(playerStartSeconds) : "00:00"} 
                        {playerEndSeconds !== null ? ` → ${formatSeconds(playerEndSeconds)}` : " → End"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {playerStartSeconds !== null && (
                        <button
                          onClick={() => {
                            setPlayerStartSeconds(null);
                            setPlayerEndSeconds(null);
                            setPlayerTriggerKey(prev => prev + 1);
                          }}
                          className="bg-white/5 hover:bg-white/10 text-gray-300 px-2 py-1 rounded text-[10px] font-sans font-medium hover:text-white border border-white/5 transition-all"
                        >
                          Reset Scope
                        </button>
                      )}
                      
                      <button
                        onClick={() => setPlayerTriggerKey(prev => prev + 1)}
                        className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 px-2 py-1 rounded text-[10px] font-sans font-medium transition-all flex items-center gap-1"
                        title="Reload from chosen start position"
                      >
                        <Repeat className="h-2.5 w-2.5" />
                        Loop Cut
                      </button>
                    </div>
                  </div>

                </div>

                {/* Executive Summary paragraph column */}
                <div className="md:col-span-5 flex flex-col gap-4 h-full md:max-h-[300px] overflow-y-auto pr-1">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-amber-500" />
                    <h3 className="font-display font-bold text-xs uppercase tracking-wider text-gray-400">
                      AI Executive Summary
                    </h3>
                  </div>

                  <div className="flex flex-col gap-3 font-sans text-xs text-gray-300 leading-relaxed max-w-none">
                    {activeResult.executiveSummary.map((para, idx) => (
                      <p key={idx} className="indent-2 border-l-2 border-white/5 pl-2">
                        {para}
                      </p>
                    ))}
                  </div>
                </div>

              </div>

              {/* Custom SVG Timeline Area Density Graph */}
              <div className="pt-2 border-t border-white/5">
                <div className="flex justify-between items-center text-xs font-mono mb-2 text-gray-400">
                  <span className="flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
                    Timeline Importance Density Grid
                  </span>
                  <span>Estimated Total Time: {activeResult.duration}</span>
                </div>

                {/* Timeline visual grid block */}
                <div className="bg-[#08090f] border border-white/5 rounded-xl p-3 relative select-none overflow-hidden">
                  
                  {/* Notch marks behind SVG */}
                  <div className="absolute inset-x-0 top-0 h-1 border-b border-dashed border-white/10 opacity-60"></div>
                  <div className="absolute inset-x-0 bottom-0 h-1 border-t border-dashed border-white/10 opacity-60"></div>

                  <svg 
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`} 
                    className="w-full h-auto overflow-visible"
                  >
                    <defs>
                      <linearGradient id="timeline-gradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                      </linearGradient>
                      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                      </filter>
                    </defs>

                    {/* Timeline grid scale lines */}
                    <line x1={borderPadding} y1={svgHeight - borderPadding} x2={svgWidth - borderPadding} y2={svgHeight - borderPadding} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                    <line x1={borderPadding} y1={borderPadding} x2={svgWidth - borderPadding} y2={borderPadding} stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="3" />
                    
                    {/* SVG area plot */}
                    {areaPath && (
                      <polygon 
                        points={areaPath} 
                        fill="url(#timeline-gradient)" 
                      />
                    )}

                    {/* SVG stroke spline */}
                    {linePath && (
                      <polyline 
                        points={linePath} 
                        fill="none" 
                        stroke="#f59e0b" 
                        strokeWidth="2.5" 
                      />
                    )}

                    {/* SVG plotting dots */}
                    {coordinates.map((coord, i) => {
                      const isActive = activeSegmentIndex === coord.index;
                      const isHovered = hoveredTimelineIndex === coord.index;

                      return (
                        <g 
                          key={i}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredTimelineIndex(coord.index)}
                          onMouseLeave={() => setHoveredTimelineIndex(null)}
                          onClick={() => handlePlaySegment(coord.seg, coord.index)}
                        >
                          <circle
                            cx={coord.x}
                            cy={coord.y}
                            r={isActive ? 7 : (isHovered ? 6 : 4)}
                            fill={isActive ? "#ffffff" : "#f59e0b"}
                            stroke={isActive ? "#f59e0b" : "#090a0f"}
                            strokeWidth={isActive ? 3 : 1.5}
                            filter={isActive || isHovered ? "url(#glow)" : undefined}
                            className="transition-all duration-150"
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Dynamic interactive details overlay on hover */}
                  {hoveredTimelineIndex !== null && timeline[hoveredTimelineIndex] && (
                    <div className="absolute top-4 left-4 bg-[#141724]/95 border border-amber-500/30 px-3 py-2 rounded-lg text-xs leading-tight z-10 max-w-xs shadow-xl backdrop-blur-sm animate-fade-in">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-amber-400 font-bold">
                          {timeline[hoveredTimelineIndex].startTime} → {timeline[hoveredTimelineIndex].endTime}
                        </span>
                        <span className="bg-amber-500 text-black px-1.5 py-0.5 rounded text-[10px] font-bold">
                          {timeline[hoveredTimelineIndex].scores.overallScore}/100 Score
                        </span>
                      </div>
                      <h4 className="font-semibold text-white line-clamp-1">{timeline[hoveredTimelineIndex].title}</h4>
                      <p className="text-[10px] text-gray-400 line-clamp-1 mt-0.5">Click to jump and review this peak segment.</p>
                    </div>
                  )}

                  {/* Absolute scale extremes legend */}
                  <div className="flex justify-between items-center text-[10px] font-mono text-gray-500 mt-1.5 px-1">
                    <span>0:00 (Start)</span>
                    <span className="text-amber-500/40">Peaks denote critical overall editorial importance scores (ID% + EM% + ENG%)</span>
                    <span>{activeResult.timeline[activeResult.timeline.length - 1]?.endTime || activeResult.duration} (End)</span>
                  </div>

                </div>
              </div>

            </div>
          )}

          {/* Sub-Tabs Console and Reports Drawer */}
          {activeResult && (
            <div className="bg-[#0f111a] rounded-2xl border border-white/5 overflow-hidden flex flex-col">
              
              {/* Tab Navigation header */}
              <div className="bg-[#0a0b11] border-b border-white/5 flex overflow-x-auto">
                <button
                  onClick={() => setActiveTab("timeline")}
                  className={`px-5 py-4 text-xs font-display font-medium uppercase tracking-wider border-b-2 transition-all shrink-0 flex items-center gap-2 ${
                    activeTab === "timeline"
                      ? "border-amber-500 text-amber-400 bg-white/5"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  <Compass className="h-4 w-4" />
                  Chronological Timeline ({timeline.length})
                </button>

                <button
                  onClick={() => setActiveTab("top10")}
                  className={`px-5 py-4 text-xs font-display font-medium uppercase tracking-wider border-b-2 transition-all shrink-0 flex items-center gap-2 ${
                    activeTab === "top10"
                      ? "border-amber-500 text-amber-400 bg-white/5"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  <Award className="h-4 w-4" />
                  Top Ranked Highlights
                </button>

                <button
                  onClick={() => setActiveTab("viewingPlan")}
                  className={`px-5 py-4 text-xs font-display font-medium uppercase tracking-wider border-b-2 transition-all shrink-0 flex items-center gap-2 ${
                    activeTab === "viewingPlan"
                      ? "border-amber-500 text-amber-400 bg-white/5"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  Condensed Viewing Plan (~10 Min)
                </button>

                <button
                  onClick={() => setActiveTab("takeaways")}
                  className={`px-5 py-4 text-xs font-display font-medium uppercase tracking-wider border-b-2 transition-all shrink-0 flex items-center gap-2 ${
                    activeTab === "takeaways"
                      ? "border-amber-500 text-amber-400 bg-white/5"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  <BookOpen className="h-4 w-4" />
                  Key takeaways
                </button>
              </div>

              {/* Tab Workspace panels */}
              <div className="p-6">
                
                {/* 1. CHRONOLOGICAL TIMELINE TAB */}
                {activeTab === "timeline" && (
                  <div className="flex flex-col gap-4">
                    
                    <div className="flex justify-between items-center mb-1 bg-white/5 px-4 py-3 rounded-xl border border-white/5">
                      <p className="text-xs text-gray-400">
                        The full chronologically mapped narrative structure. Click on any segment to load it in the viewport player.
                      </p>
                      <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono text-gray-500">
                        <span>Score Weights: Density 30%</span>
                        <span>•</span>
                        <span>Engagement 20%</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      {timeline.map((seg, idx) => {
                        const isCurrentPlaying = activeSegmentIndex === idx;

                        return (
                          <div
                            key={idx}
                            id={`timeline-item-${idx}`}
                            className={`p-4 rounded-xl border text-left transition-all relative group flex flex-col sm:flex-row gap-4 items-start sm:items-center ${
                              isCurrentPlaying 
                                ? "bg-amber-500/10 border-amber-500/40 shadow-md shadow-amber-500/5 ring-1 ring-amber-500/20" 
                                : "bg-[#08090f]/80 border-white/5 hover:border-white/10"
                            }`}
                          >
                            
                            {/* Action Left / play badge index */}
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono text-xs text-gray-500 w-5 text-right">
                                {idx + 1}.
                              </span>

                              <button
                                onClick={() => handlePlaySegment(seg, idx)}
                                className={`h-10 w-10 rounded-lg flex items-center justify-center transition-all shrink-0 border ${
                                  isCurrentPlaying 
                                    ? "bg-amber-500 border-amber-400 text-black shadow-lg shadow-orange-500/10" 
                                    : "bg-white/5 border-white/5 text-amber-500 hover:bg-amber-500 hover:text-black hover:border-amber-400"
                                }`}
                              >
                                <Play className="h-4 w-4 fill-current stroke-[2.5]" />
                              </button>

                              <div className="flex flex-col text-left">
                                <span className="font-mono text-xs text-amber-500 font-bold bg-[#14151e] border border-white/5 px-2 py-0.5 rounded-md">
                                  {seg.startTime} → {seg.endTime}
                                </span>
                                <span className="text-[10px] text-gray-500 font-mono mt-1">Duration: {formatSeconds(seg.endSeconds - seg.startSeconds)}</span>
                              </div>
                            </div>

                            {/* Center Summary description */}
                            <div className="flex-1 min-w-0 pr-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-display font-semibold text-sm text-white group-hover:text-amber-400 transition-colors">
                                  {seg.title}
                                </h3>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-black">
                                  Score {seg.scores.overallScore}/100
                                </span>
                              </div>
                              <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                                {seg.description}
                              </p>
                              <p className="text-[11px] text-gray-500 mt-1.5 italic font-sans flex items-start gap-1">
                                <span className="text-amber-500 font-medium shrink-0">Selection Basis:</span>
                                {seg.reason}
                              </p>
                            </div>

                            {/* Right scores breakdown dashboard */}
                            <div className="w-full sm:w-auto shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/5">
                              <div className="grid grid-cols-5 gap-1.5 text-center text-[9px] font-mono text-gray-400 bg-black/40 px-3 py-2 rounded-lg border border-white/5">
                                <div className="flex flex flex-col">
                                  <span>ID</span>
                                  <strong className="text-gray-200 mt-0.5">{seg.scores.informationDensity}</strong>
                                </div>
                                <div className="flex flex flex-col">
                                  <span>EM</span>
                                  <strong className="text-gray-200 mt-0.5">{seg.scores.emotionalImpact}</strong>
                                </div>
                                <div className="flex flex flex-col">
                                  <span>EG</span>
                                  <strong className="text-gray-200 mt-0.5">{seg.scores.viewerEngagement}</strong>
                                </div>
                                <div className="flex flex flex-col">
                                  <span>VI</span>
                                  <strong className="text-gray-200 mt-0.5">{seg.scores.visualSignificance}</strong>
                                </div>
                                <div className="flex flex flex-col">
                                  <span>NA</span>
                                  <strong className="text-gray-200 mt-0.5">{seg.scores.storyContribution}</strong>
                                </div>
                              </div>
                            </div>

                          </div>
                        );
                      })}
                    </div>

                  </div>
                )}

                {/* 2. TOP RANKED HIGHLIGHTS TAB (Rank #1 -> Rank #10) */}
                {activeTab === "top10" && (
                  <div className="flex flex-col gap-4">
                    <div className="bg-[#08090f] p-4 rounded-xl border border-white/5 mb-1 flex items-center justify-between text-xs text-gray-400">
                      <span>Ranks are calculated based on weighted criteria (Information Intensity + Engagement Potential).</span>
                      <span className="font-semibold text-amber-500 font-mono">Total Extracted: {activeResult.top10Highlights.length} Peaks</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {activeResult.top10Highlights.map((hl, index) => {
                        const isRank1 = hl.rank === 1;
                        const isRank2 = hl.rank === 2;
                        const isRank3 = hl.rank === 3;

                        return (
                          <div
                            key={index}
                            className={`p-4 rounded-xl border bg-[#08090f]/60 text-left flex flex-col gap-3 relative overflow-hidden transition-all hover:border-white/10 ${
                              isRank1 
                                ? "border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-transparent" 
                                : "border-white/5"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                isRank1 
                                  ? "bg-amber-500 text-black" 
                                  : isRank2 || isRank3 
                                    ? "bg-amber-300/20 text-amber-300"
                                    : "bg-white/5 text-gray-400"
                              }`}>
                                Rank #{hl.rank}
                              </span>

                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-gray-500">Score:</span>
                                <strong className="text-xs text-amber-400 font-mono font-bold bg-[#14151e] px-1.5 py-0.5 rounded">
                                  {hl.importanceScore}/100
                                </strong>
                              </div>
                            </div>

                            <p className="text-xs text-gray-200 leading-relaxed font-sans mt-1">
                              {hl.summary}
                            </p>

                            <div className="flex justify-between items-center text-[10px] pt-2 mt-auto border-t border-white/5 text-gray-500">
                              <span className="font-mono text-amber-400/80">{hl.timestamp}</span>
                              <button
                                onClick={() => handlePlayViewingPlan(hl.startSeconds, hl.startSeconds + 120, index)}
                                className="text-xs hover:text-white text-gray-400 flex items-center gap-1 font-sans transition-colors"
                              >
                                <span>Quick Jam Stream</span>
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. CONDENSED 10-MINUTE VIEWING PLAN TAB */}
                {activeTab === "viewingPlan" && (
                  <div className="flex flex-col gap-4">
                    
                    <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div>
                        <h4 className="text-sm font-semibold text-white flex items-center gap-1">
                          <CheckCircle className="h-4 w-4 text-amber-500" />
                          Recommended 10-Minute Narrative Cut
                        </h4>
                        <p className="text-xs text-gray-400 mt-1">
                          This plan extracts a cumulative {calculateTotalViewingPlanDuration()} of sequential highlights that capture the entire thesis of the video.
                        </p>
                      </div>
                      
                      <button
                        onClick={() => {
                          if (activeResult.condensedViewingPlan.length > 0) {
                            const first = activeResult.condensedViewingPlan[0];
                            handlePlayViewingPlan(first.startSeconds, first.endSeconds, 0);
                          }
                        }}
                        className="bg-amber-500 text-black px-4 py-2 rounded-lg text-xs font-semibold hover:bg-amber-400 transition-colors shrink-0 flex items-center gap-1.5"
                      >
                        <Play className="h-3.5 w-3.5 fill-black" />
                        <span>Begin Sequence</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-3">
                      {activeResult.condensedViewingPlan.map((vp, index) => (
                        <div
                          key={index}
                          className="p-4 rounded-xl border border-white/5 bg-[#08090f]/70 text-left flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between transition-all hover:border-white/10"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center font-mono font-bold text-xs text-amber-500">
                              {vp.segmentNumber}
                            </div>

                            <div className="flex flex-col text-left">
                              <span className="font-mono text-xs text-gray-400">Sequence Interval</span>
                              <strong className="text-sm text-white font-mono mt-0.5">{vp.timestamp}</strong>
                            </div>
                          </div>

                          <div className="flex-1 min-w-0 px-2">
                            <span className="text-[10px] font-mono text-gray-500">Duration: {vp.duration}</span>
                            <p className="text-xs text-gray-300 mt-1">{vp.whyWatch}</p>
                          </div>

                          <button
                            onClick={() => handlePlayViewingPlan(vp.startSeconds, vp.endSeconds, index)}
                            className="bg-white/5 hover:bg-white/10 text-white px-3.5 py-1.5 rounded-lg text-xs border border-white/10 transition-colors flex items-center gap-1 hover:border-amber-500/30 font-medium"
                          >
                            <span>Play Cut</span>
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>

                  </div>
                )}

                {/* 4. KEY TAKEAWAYS TAB */}
                {activeTab === "takeaways" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                    
                    {/* Main Ideas Card */}
                    <div className="bg-[#08090f] border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
                      <div className="flex items-center gap-2.5 pb-2 border-b border-white/5">
                        <div className="h-7 w-7 rounded-lg bg-orange-500/10 flex items-center justify-center">
                          <Lightbulb className="h-4 w-4 text-orange-400" />
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">Main Core Ideas</h3>
                      </div>

                      <ul className="flex flex-col gap-3 text-xs text-gray-300">
                        {activeResult.keyTakeaways.mainIdeas.map((idea, idx) => (
                          <li key={idx} className="flex gap-2.5 items-start">
                            <span className="text-orange-500 text-xs select-none mt-0.5">●</span>
                            <span className="leading-relaxed">{idea}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Lessons Learned Card */}
                    <div className="bg-[#08090f] border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
                      <div className="flex items-center gap-2.5 pb-2 border-b border-white/5">
                        <div className="h-7 w-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                          <BookOpen className="h-4 w-4 text-amber-500" />
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">Lessons Learned</h3>
                      </div>

                      <ul className="flex flex-col gap-3 text-xs text-gray-300">
                        {activeResult.keyTakeaways.lessonsLearned.map((lesson, idx) => (
                          <li key={idx} className="flex gap-2.5 items-start">
                            <span className="text-amber-500 text-xs select-none mt-0.5">●</span>
                            <span className="leading-relaxed">{lesson}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Critical Conclusions Card */}
                    <div className="bg-[#08090f] border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
                      <div className="flex items-center gap-2.5 pb-2 border-b border-white/5">
                        <div className="h-7 w-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                          <CheckCircle className="h-4 w-4 text-blue-400" />
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">Critical Conclusions</h3>
                      </div>

                      <ul className="flex flex-col gap-3 text-xs text-gray-300">
                        {activeResult.keyTakeaways.criticalConclusions.map((conclusion, idx) => (
                          <li key={idx} className="flex gap-2.5 items-start">
                            <span className="text-blue-500 text-xs select-none mt-0.5">●</span>
                            <span className="leading-relaxed">{conclusion}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Actionable Insights Card */}
                    <div className="bg-[#08090f] border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
                      <div className="flex items-center gap-2.5 pb-2 border-b border-white/5">
                        <div className="h-7 w-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                          <TrendingUp className="h-4 w-4 text-emerald-400" />
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">Actionable Insights</h3>
                      </div>

                      <ul className="flex flex-col gap-3 text-xs text-gray-300">
                        {activeResult.keyTakeaways.actionableInsights.map((insight, idx) => (
                          <li key={idx} className="flex gap-2.5 items-start bg-[#121b15] border border-emerald-500/15 p-2.5 rounded-xl">
                            <span className="text-emerald-400 text-xs select-none mt-0.5">●</span>
                            <span className="leading-relaxed font-medium text-[#e6f4ea]">{insight}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                  </div>
                )}

              </div>

            </div>
          )}

        </div>

      </main>

      {/* Footer Branding Area */}
      <footer className="border-t border-white/5 py-8 bg-[#090b11] text-xs text-gray-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>YouTube Smart Highlight Extractor | Powered securely by Gemini 3.5 Models.</p>
          <div className="flex items-center gap-4 text-[10px] font-mono">
            <span>Server Version: API-v3.2</span>
            <span>•</span>
            <span>Developer Space: Offline-Ready</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
