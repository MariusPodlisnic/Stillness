# Stillness Zero-Log AI Coach Worker

This tiny Cloudflare Worker proxies requests to the **Gemini API** without storing any logs, user IDs, or app usage history.

## Deploy in 3 Steps

1. Install Wrangler:
   ```bash
   npm install -g wrangler
   wrangler login
   ```
2. Set your Gemini API key as an encrypted Worker secret:
   ```bash
   cd worker
   wrangler secret put GEMINI_API_KEY
   ```
3. Deploy:
   ```bash
   wrangler deploy
   ```

Copy the deployed `https://stillness-coach-worker.<subdomain>.workers.dev` URL into **Settings → AI Coach Proxy** inside Stillness. If left blank, Stillness automatically uses its built-in offline smart coach.
