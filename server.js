
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "1mb" }));

const PORT = Number(process.env.PORT || 3000);
const API_URL = "https://api.dev.runwayml.com/v1";
const API_KEY = process.env.VIDEO_API_KEY;
const API_VERSION = "2024-11-06";

app.get("/", (_req, res) => {
  res.send("Roblox Video Creator MCP is running!");
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "roblox-video-creator",
    videoProviderConfigured: Boolean(API_KEY)
  });
});

async function runwayRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "X-Runway-Version": API_VERSION,
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const raw = await response.text();
  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    data = { message: raw };
  }

  if (!response.ok) {
    throw new Error(
      `Runway HTTP ${response.status}: ${JSON.stringify(data).slice(0, 1500)}`
    );
  }

  return data;
}

function makeServer() {
  const server = new McpServer({
    name: "roblox-video-creator",
    version: "1.0.0"
  });

  server.tool(
    "create_roblox_video",
    "Create a Roblox-inspired animated video using Runway.",
    {
      story: z.string().min(10).max(5000),
      duration_seconds: z.union([
        z.literal(5),
        z.literal(10)
      ]).default(5),
      aspect_ratio: z.enum([
        "9:16",
        "16:9",
        "1:1"
      ]).default("9:16"),
      language: z.string().max(40).default("English")
    },
    async ({ story, duration_seconds, aspect_ratio, language }) => {
      if (!API_KEY) {
        return {
          isError: true,
          content: [{
            type: "text",
            text: "VIDEO_API_KEY is missing in Render Environment."
          }]
        };
      }

      try {
        const ratio = {
          "9:16": "720:1280",
          "16:9": "1280:720",
          "1:1": "960:960"
        }[aspect_ratio];

        const prompt = [
          "Create an original Roblox-inspired blocky 3D cinematic animation.",
          `Story: ${story}`,
          "Use colorful Roblox-style avatars and detailed game environments.",
          "Keep character appearances consistent.",
          "Use cinematic camera movements and smooth scene transitions.",
          `Language for any requested dialogue: ${language}.`,
          "Make the result suitable for a general audience."
        ].join("\n");

        const data = await runwayRequest("/text_to_video", {
          method: "POST",
          body: JSON.stringify({
            model: "seedance2_5",
            promptText: prompt,
            duration: duration_seconds,
            ratio
          })
        });

        return {
          content: [{
            type: "text",
            text: [
              "Video generation submitted!",
              `Job ID: ${data.id}`,
              `Status: ${data.status}`,
              "Use get_video_job_status to check progress."
            ].join("\n")
          }]
        };

      } catch (error) {
        return {
          isError: true,
          content: [{
            type: "text",
            text: error.message
          }]
        };
      }
    }
  );

  server.tool(
    "get_video_job_status",
    "Check the status and output of a Runway video generation.",
    {
      job_id: z.string().min(1).max(300)
    },
    async ({ job_id }) => {
      if (!API_KEY) {
        return {
          isError: true,
          content: [{
            type: "text",
            text: "VIDEO_API_KEY is missing."
          }]
        };
      }

      try {
        const data = await runwayRequest(
          `/tasks/${encodeURIComponent(job_id)}`
        );

        return {
          content: [{
            type: "text",
            text: JSON.stringify(data, null, 2).slice(0, 4000)
          }]
        };

      } catch (error) {
        return {
          isError: true,
          content: [{
            type: "text",
            text: error.message
          }]
        };
      }
    }
  );

  return server;
}

app.all("/mcp", async (req, res) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  res.on("close", () => {
    transport.close().catch(() => {});
  });

  try {
    const server = makeServer();
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error"
        },
        id: null
      });
    }
  }
});

app.listen(PORT, () => {
  console.log(`Roblox Video Creator running on port ${PORT}`);
});
