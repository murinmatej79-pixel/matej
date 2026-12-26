# Roblox Video Creator MCP (starter)

This project creates a remote MCP server using Streamable HTTP. It exposes:
- `create_roblox_video`
- `get_video_job_status`

## Important limitation

This is a deployable MCP starter, **not a complete video-generation integration yet**.
A real video provider must be connected. The adapter in `server.js` expects a provider
with this contract:

### Create job
`POST VIDEO_API_URL`

Headers:
`Authorization: Bearer VIDEO_API_KEY`
`Content-Type: application/json`

JSON body:
```json
{
  "prompt": "Full video prompt",
  "duration_seconds": 60,
  "aspect_ratio": "9:16"
}
```

Expected JSON response (example):
```json
{
  "id": "job_123",
  "status": "queued",
  "output_url": null
}
```

### Check job
`GET VIDEO_API_URL/{job_id}`

Same Authorization header. The provider should return JSON including status and,
when complete, an output URL. Most commercial video APIs have their own request
and response formats; their adapter must be adjusted before real generation works.

## Deploy on Render

1. Put this folder into a GitHub repository.
2. In Render, choose **New → Blueprint** and select that repository.
3. Render reads `render.yaml` and creates the web service.
4. Add provider environment variables only after choosing a compatible provider.
5. After deployment, copy the service URL and append `/mcp`.

Your MCP endpoint will look like:
`https://YOUR-SERVICE-NAME.onrender.com/mcp`

The address above is a pattern, not a live server URL.

## Connect to Claude

In Claude, open Settings → Connectors → Add custom connector (wording can vary),
then paste the deployed HTTPS MCP URL ending in `/mcp`.

## Local test

Requires Node.js 20+.

```bash
npm install
npm start
```

Open `http://localhost:3000/health` to see whether the server is running.
The local address is not publicly reachable by Claude as a remote connector.

## Security

- Never commit `.env` or API keys to GitHub.
- Store secrets in your hosting provider's environment-variable settings.
- Do not paste provider API keys into Claude chat.
- Use an adult's help for any account that requires payment or billing.
