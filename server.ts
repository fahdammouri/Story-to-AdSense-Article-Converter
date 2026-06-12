import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // OpenAI Proxy Route
  app.post("/api/ai", async (req, res) => {
    const { apiKey, model, messages, response_format } = req.body;
    
    if (!apiKey) {
      return res.status(400).json({ error: "API Key is required" });
    }

    try {
      const openai = new OpenAI({ apiKey });
      const response = await openai.chat.completions.create({
        model: model || "gpt-4o-mini",
        messages,
        response_format
      });
      res.json(response);
    } catch (error: any) {
      console.error("OpenAI Proxy Error:", error);
      res.status(error.status || 500).json({ 
        error: error.message || "An error occurred during OpenAI request" 
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
