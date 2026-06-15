import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const PORT = 3000;

// Lazy initialize Gemini client to prevent startup failure if API key is temporarily missing
let aiInstance: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in the environment variables.");
    }
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

// Utility to parse YouTube Video ID from any standard link
function extractVideoId(url: string): string | null {
  if (!url) return null;
  try {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
    const match = url.match(regExp);
    if (match && match[2].length === 11) {
      return match[2];
    }
  } catch (e) {
    console.error("Error parsing video ID:", e);
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // API 1: Extract YouTube Meta via oEmbed
  app.get("/api/youtube-meta", async (req, res) => {
    const videoUrl = req.query.url as string;
    if (!videoUrl) {
      return res.status(400).json({ error: "YouTube URL is required." });
    }

    const videoId = extractVideoId(videoUrl);
    if (!videoId) {
      return res.status(400).json({ error: "Could not parse a valid 11-character YouTube video ID. Check URL." });
    }

    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
      const response = await fetch(oembedUrl);
      
      if (!response.ok) {
        // Fallback metadata if oEmbed fails or is private/country-restricted
        return res.json({
          videoId,
          title: "YouTube Video",
          author: "Content Creator",
          thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        });
      }

      const data = await response.json();
      return res.json({
        videoId,
        title: data.title || "YouTube Video",
        author: data.author_name || "Content Creator",
        thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
      });
    } catch (e: any) {
      console.error("YouTube Metadata fetch error:", e);
      return res.json({
        videoId,
        title: "YouTube Video",
        author: "Content Creator",
        thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
      });
    }
  });

  // API 2: Analyze YouTube Video using Gemini-3.5-flash and Web Grounding
  app.post("/api/analyze-video", async (req, res) => {
    const { videoId, title, author, description, customTranscript } = req.body;

    if (!videoId) {
      return res.status(400).json({ error: "Video ID is required for analysis." });
    }

    try {
      const ai = getGeminiClient();

      // Formulate detailed, structuring instruction for Gemini
      const prompt = `
        You are an advanced AI video analysis and highlight extraction system. You think like a professional documentary producer and media editor carefully selecting the most valuable moments of a video.
        
        Analyze the following YouTube video and extract its key milestones, summaries, ranking table, and insights.
        Video Title: "${title || "Unknown Title"}"
        Creator/Channel: "${author || "Unknown Creator"}"
        Video ID: "${videoId}"
        
        ${customTranscript ? `User provided full or partial transcript:\n"""\n${customTranscript}\n"""` : ""}
        ${description ? `Video Description/Outline:\n"""\n${description}\n"""` : ""}

        Use Google Search grounding to find more information, key ideas, tutorials, visual demos, or timelines related to this specific video ID or video title to ensure high factual accuracy if your knowledge base allows. Otherwise, structure the details logically based on the provided title, description, or transcript.

        Strict Deliverables needed:
        1. Executive Summary: 3-5 comprehensive, high-value paragraphs summarizing the core message, narrative structure, and thematic beats.
        2. Chronicle Timeline: A detailed series of scenes/segments (minimum 5, maximum 15). Each segment must include start and end times, accurate converted start/end seconds, Scene Title, Detailed Description, Significance explanation, and breakdown of visual/emotional/knowledge scores.
        3. Top 10 Highlights: Ten of the extracted segments ranked from Rank #1 (highest significance score) to Rank #10 (lowest). If the video is very short, you may list as many ranks as reasonable but try to provide exactly 10.
        4. Condensed Viewing Plan: An optimal viewing checklist of 3-7 key clips that sum to a total viewing time of approximately 10 minutes (between 8 and 12 minutes) of highly dense highlights. Show why each segment is selected.
        5. Key Takeaways: Organized lists of 'mainIdeas', 'lessonsLearned', 'criticalConclusions', and 'actionableInsights'.

        Make sure chronologies start from 00:00:00 or 00:00, progress sequentially, and are fully aligned (e.g. if startTime is "00:02:15", then startSeconds must equal 135).
      `;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          channel: { type: Type.STRING },
          duration: { type: Type.STRING, description: "Estimated total duration of the video, e.g. '18:45' or '1h 12m'." },
          executiveSummary: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Exactly 3 to 5 highly polished, journalistic paragraphs summarizing the key theme and overview."
          },
          timeline: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: { type: Type.STRING, description: "Format: hh:mm:ss or mm:ss" },
                endTime: { type: Type.STRING, description: "Format: hh:mm:ss or mm:ss" },
                startSeconds: { type: Type.INTEGER, description: "Start timestamp converted to total elapsed seconds" },
                endSeconds: { type: Type.INTEGER, description: "End timestamp converted to total elapsed seconds" },
                title: { type: Type.STRING, description: "A catchy visual/educational title" },
                description: { type: Type.STRING, description: "Factual, detailed description of what happens" },
                reason: { type: Type.STRING, description: "Crucial qualitative explanation of why this was selected" },
                scores: {
                  type: Type.OBJECT,
                  properties: {
                    informationDensity: { type: Type.INTEGER, description: "Score out of 100" },
                    emotionalImpact: { type: Type.INTEGER, description: "Score out of 100" },
                    viewerEngagement: { type: Type.INTEGER, description: "Score out of 100" },
                    visualSignificance: { type: Type.INTEGER, description: "Score out of 100" },
                    storyContribution: { type: Type.INTEGER, description: "Score out of 100" },
                    overallScore: { type: Type.INTEGER, description: "Weighted average: (30% density) + (20% emotional) + (20% engagement) + (15% visual) + (15% story). Round to 1-100" }
                  },
                  required: ["informationDensity", "emotionalImpact", "viewerEngagement", "visualSignificance", "storyContribution", "overallScore"]
                }
              },
              required: ["startTime", "endTime", "startSeconds", "endSeconds", "title", "description", "reason", "scores"]
            }
          },
          top10Highlights: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rank: { type: Type.INTEGER },
                timestamp: { type: Type.STRING, description: "Format: 'startTime - endTime'" },
                startSeconds: { type: Type.INTEGER },
                importanceScore: { type: Type.INTEGER },
                summary: { type: Type.STRING, description: "A robust description of this specific highlighted moment and details" }
              },
              required: ["rank", "timestamp", "startSeconds", "importanceScore", "summary"]
            }
          },
          condensedViewingPlan: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                segmentNumber: { type: Type.INTEGER },
                timestamp: { type: Type.STRING, description: "Format: 'startTime - endTime'" },
                startSeconds: { type: Type.INTEGER },
                endSeconds: { type: Type.INTEGER },
                duration: { type: Type.STRING, description: "Format like '2m 15s'" },
                whyWatch: { type: Type.STRING, description: "Value proposition for the 10-minute viewing sequence" }
              },
              required: ["segmentNumber", "timestamp", "startSeconds", "endSeconds", "duration", "whyWatch"]
            }
          },
          keyTakeaways: {
            type: Type.OBJECT,
            properties: {
              mainIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              lessonsLearned: { type: Type.ARRAY, items: { type: Type.STRING } },
              criticalConclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionableInsights: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["mainIdeas", "lessonsLearned", "criticalConclusions", "actionableInsights"]
          }
        },
        required: [
          "title",
          "channel",
          "duration",
          "executiveSummary",
          "timeline",
          "top10Highlights",
          "condensedViewingPlan",
          "keyTakeaways"
        ]
      };

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction: "You are the ultimate YouTube Smart Highlight Extractor. You generate analytical video breakdowns in perfect structure. Rely heavily on search grounding to ensure timestamps and highlights represent genuine moments from the actual video.",
          responseMimeType: "application/json",
          responseSchema: responseSchema,
          tools: [{ googleSearch: {} }],
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("Empty response received from the Gemini analysis engine.");
      }

      // Parse JSON
      const parsedData = JSON.parse(responseText);
      
      // Send back response
      res.json(parsedData);

    } catch (e: any) {
      console.error("Gemini analysis execution error:", e);
      res.status(500).json({ error: e.message || "An unexpected error occurred during AI analysis." });
    }
  });

  // Serve static UI assets (Vite runtime hook)
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server fully online on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((e) => {
  console.error("Failed to bootstrap server container:", e);
});
