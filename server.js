import express from "express";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "1mb" }));

const PORT = Number(process.env.PORT || 3000);
const VIDEO_API_URL = process.env.VIDEO_API_URL;
const VIDEO_API_KEY = process.env.VIDEO_API_KEY;

app.get("/", (_req, res) => {
  res.type("text").send("Roblox Video Creator MCP server is running.");
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "roblox-video-creator-mcp",
    videoProviderConfigured: Boolean(VIDEO_API_URL && VIDEO_API_KEY)
  });
});

function makeServer() {
  const server = new McpServer({
    name: "roblox-video-creator",
    version: "0.1.0"
  });

  server.tool(
    "create_roblox_video",
    "Submit a Roblox-style animated video request to the configured video provider. Requires a compatible provider adapter configured by the server owner.",
    {
      story: z.string().min(10).max(5000).describe("Story idea and plot"),
      duration_seconds: z.number().int().min(10).max(120).default(60),
      visual_style: z.string().max(500).default("Roblox-inspired blocky 3D cinematic animation"),
      aspect_ratio: z.enum(["9:16", "16:9", "1:1"]).default("9:16"),
      language: z.string().max(40).default("English")
    },
    async ({ story, duration_seconds, visual_style, aspect_ratio, language }) => {
      if (!VIDEO_API_URL || !VIDEO_API_KEY) {
        return {
          isError: true,
          content: [{
            type: "text",
            text: "The MCP server is online, but video generation is not configured yet. The server owner must connect a video-generation provider and set VIDEO_API_URL and VIDEO_API_KEY in the hosting environment. Do not paste API keys into Claude chat."
          }]
        };
      }

      try {
        const response = await fetch(VIDEO_API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${VIDEO_API_KEY}`
          },
          body: JSON.stringify({
            prompt: [
              "Create an original Roblox-inspired blocky 3D animated video.",
              `Story: ${story}`,
              `Duration: ${duration_seconds} seconds.`,
              `Visual style: ${visual_style}.`,
              `Aspect ratio: ${aspect_ratio}.`,
              `Spoken language and subtitles: ${language}.`,
              "Keep character appearance consistent across all shots. Use clear scene transitions, expressive avatars, and readable subtitles."
            ].join("\n"),
            duration_seconds,
            aspect_ratio
          })
        });

        const raw = await response.text();
        let data;
        try { data = JSON.parse(raw); } catch { data = { raw }; }

        if (!response.ok) {
          return {
            isError: true,
            content: [{
              type: "text",
              text: `Video provider returned HTTP ${response.status}: ${JSON.stringify(data).slice(0, 2500)}`
            }]
          };
        }

        return {
          content: [{
            type: "text",
            text: [
              "Video job submitted.",
              `Job ID: ${data.id ?? data.job_id ?? "Not returned"}`,
              `Status: ${data.status ?? "submitted"}`,
              `Output URL: ${data.output_url ?? data.url ?? "Not available yet"}`,
              "",
              "Provider response:",
              JSON.stringify(data).slice(0, 3500)
            ].join("\n")
          }]
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: `Could not contact video provider: ${error.message}` }]
        };
      }
    }
  );

  server.tool(
    "get_video_job_status",
    "Check the status of a previously submitted video job. Requires a compatible provider status endpoint.",
    {
      job_id: z.string().min(1).max(300)
    },
    async ({ job_id }) => {
      if (!VIDEO_API_URL || !VIDEO_API_KEY) {
        return {
          isError: true,
          content: [{ type: "text", text: "Video provider is not configured on this server yet." }]
        };
      }

      try {
        const const statusUrl = `${VIDEO_API_URL.replace(/\/$/, "")}/${encodeURIComponent(job_id)}`; = `${VIDEO_API_URL.replace(/\\/$/, "")}/${encodeURIComponent(job_id)}`;
        const response = await fetch(const statusUrl = `${VIDEO_API_URL.replace(/\/$/, "")}/${encodeURIComponent(job_id)}`;, {
          headers: { "Authorization": `Bearer ${VIDEO_API_KEY}` }
        });
        const raw = await response.text();
        if (!response.ok) {
          return {
            isError: true,
            content: [{ type: "text", text: `Status check failed with HTTP ${response.status}: ${raw.slice(0, 2000)}` }]
          };
        }
        return { content: [{ type: "text", text: raw.slice(0, 4000) }] };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: `Could not check job: ${error.message}` }]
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
    console.error("MCP request failed:", error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null
      });
    }
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Roblox Video Creator MCP listening on port ${PORT}`);
});
