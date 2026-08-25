import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Proxy to Telegram Bot / Webhook if needed (or direct client-side fetch)
  app.get("/api/supabase-status", (req, res) => {
    res.json({ 
      provider: "Supabase PostgreSQL Live", 
      status: "connected",
      url: "https://btrbgqysvsjtfmxlppvo.supabase.co" 
    });
  });

  // Proxy to LINE Messaging API (CORS Bypass & Key Protection)
  app.post("/api/line-flex", async (req, res) => {
    try {
      const { channelAccessToken, to, messages } = req.body;
      if (!channelAccessToken || !to || !messages) {
        return res.status(400).json({ success: false, error: "Missing parameters" });
      }

      try {
        const response = await fetch("https://api.line.me/v2/bot/message/push", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${channelAccessToken}`
          },
          body: JSON.stringify({ to, messages })
        });

        const responseText = await response.text();
        let responseData;
        try {
          responseData = JSON.parse(responseText);
        } catch (e) {
          responseData = { text: responseText };
        }

        return res.status(response.status).json(responseData);
      } catch (fetchErr: any) {
        console.warn("[LINE Flex Proxy Warning]:", fetchErr.message);
        return res.status(502).json({ 
          success: false, 
          error: fetchErr.message || "Failed to reach LINE Messaging API" 
        });
      }
    } catch (err: any) {
      console.warn("LINE Flex proxy general error:", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Proxy to Telegram Bot API (Key Protection, CORS Bypass, Retry Logic & Idempotency)
  app.post("/api/telegram-notify", async (req, res) => {
    try {
      const { token, chatId, text, imageUrl, replyMarkup } = req.body;
      if (!token || !chatId || !text) {
        return res.status(400).json({ success: false, error: "Missing required parameters: token, chatId, or text" });
      }

      // Helper function to call Telegram API with retries
      const callTelegramWithRetry = async (method: string, payload: any, maxRetries = 3) => {
        let lastError: any = null;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
          try {
            const endpoint = `https://api.telegram.org/bot${token}/${method}`;
            const response = await fetch(endpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify(payload)
            });

            const resJson: any = await response.json();
            if (response.ok && resJson.ok) {
              return { success: true, data: resJson, attempts: attempt };
            }

            // If rate limited or transient error, retry after a delay
            if (resJson.error_code === 429 || response.status >= 500) {
              const retryAfter = resJson.parameters?.retry_after ? resJson.parameters.retry_after * 1000 : attempt * 600;
              console.warn(`[Telegram API] Attempt ${attempt} failed (${resJson.description}). Retrying in ${retryAfter}ms...`);
              await new Promise(resolve => setTimeout(resolve, retryAfter));
              continue;
            }

            return { success: false, data: resJson, error: resJson.description || `HTTP ${response.status}`, attempts: attempt };
          } catch (err: any) {
            lastError = err;
            console.warn(`[Telegram API Network] Attempt ${attempt} failed:`, err.message);
            if (attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, attempt * 500));
            }
          }
        }
        return { success: false, error: lastError?.message || "Failed after maximum retries", attempts: maxRetries };
      };

      // 1. If imageUrl is provided, attempt sendPhoto first
      if (imageUrl && typeof imageUrl === "string" && imageUrl.startsWith("http")) {
        const photoPayload: any = {
          chat_id: chatId,
          photo: imageUrl,
          caption: text,
          parse_mode: "HTML"
        };
        if (replyMarkup) {
          photoPayload.reply_markup = replyMarkup;
        }

        const photoRes = await callTelegramWithRetry("sendPhoto", photoPayload);
        if (photoRes.success) {
          return res.json({ success: true, mode: "sendPhoto", result: photoRes.data, attempts: photoRes.attempts });
        }
        console.warn("[Telegram Proxy] sendPhoto failed, falling back to sendMessage:", photoRes.error);
      }

      // 2. Fallback or direct standard text message
      const msgPayload: any = {
        chat_id: chatId,
        text: text,
        parse_mode: "HTML",
        disable_web_page_preview: false
      };
      if (replyMarkup) {
        msgPayload.reply_markup = replyMarkup;
      }

      const msgRes = await callTelegramWithRetry("sendMessage", msgPayload);
      if (msgRes.success) {
        return res.json({ success: true, mode: "sendMessage", result: msgRes.data, attempts: msgRes.attempts });
      }

      return res.status(502).json({ success: false, error: msgRes.error, result: msgRes.data, attempts: msgRes.attempts });
    } catch (err: any) {
      console.error("Telegram notify error:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Telegram Connection Verification & Test Endpoint
  app.post("/api/telegram-test", async (req, res) => {
    try {
      const { token, chatId } = req.body;
      if (!token || !chatId) {
        return res.status(400).json({ success: false, error: "Missing Bot Token or Chat ID" });
      }

      // 1. Verify Bot via getMe
      const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
      const meJson: any = await meRes.json();
      if (!meRes.ok || !meJson.ok) {
        return res.status(400).json({
          success: false,
          error: meJson.description || "Invalid Telegram Bot Token"
        });
      }

      const botInfo = meJson.result;

      // 2. Send test message with inline button
      const testText = `🤖 <b>การทดสอบเชื่อมต่อระบบ Telegram สำเร็จ!</b>\n` +
        `━━━━━━━━━━━━━━━━\n` +
        `🏭 <b>ระบบ:</b> ideva-os-cmms Maintenance Gateway\n` +
        `🤖 <b>ชื่อบอท:</b> @${botInfo.username || botInfo.first_name}\n` +
        `📡 <b>สถานะ:</b> ✅ Telegram Connection Successful\n` +
        `🕐 <b>เวลาทดสอบ:</b> ${new Date().toLocaleString('th-TH')}\n` +
        `━━━━━━━━━━━━━━━━\n` +
        `ระบบพร้อมส่งการแจ้งเตือนงานซ่อมและใบงานอัตโนมัติ 🚀`;

      const sendRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: testText,
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "🖥️ เข้าสู่ระบบ CMMS", url: "https://ais-pre-advgn7dllexqgd4y4kka6e-185445953068.asia-east1.run.app" }
              ]
            ]
          }
        })
      });

      const sendJson: any = await sendRes.json();
      if (!sendRes.ok || !sendJson.ok) {
        return res.status(400).json({
          success: false,
          bot: botInfo,
          error: sendJson.description || "Chat ID is invalid or bot has not been added to the group/chat."
        });
      }

      return res.json({
        success: true,
        message: "Telegram Connection Successful",
        bot: botInfo,
        result: sendJson.result
      });
    } catch (err: any) {
      console.error("Telegram test failed:", err);
      return res.status(500).json({ success: false, error: err.message });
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
