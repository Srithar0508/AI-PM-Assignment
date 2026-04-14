const express = require("express");
const axios = require("axios");
const cheerio = require("cheerio");
const cors = require("cors");
const multer = require("multer"); // ✅ added
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json()); // ✅ keep this (safe)

// 🔥 multer setup (for image upload)
const upload = multer({ dest: "uploads/" });

app.post("/generate", upload.single("image"), async (req, res) => {
    const { ad, url } = req.body;
    const image = req.file; // ✅ image comes here

    console.log("Ad:", ad);
    console.log("URL:", url);
    console.log("Image:", image);

    try {
        // ✅ Fetch page safely
        const response = await axios.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0",
                Accept: "text/html",
            },
            timeout: 10000,
            validateStatus: () => true,
        });

        let html = response.data;

        // 🔥 fallback HTML if blocked
        if (!html || typeof html !== "string") {
            html = `
        <html>
          <body>
            <h1>Sample Product</h1>
            <p>Best quality items available.</p>
            <button>Shop Now</button>
          </body>
        </html>
      `;
        }

        // ✅ Extract text
        const $ = cheerio.load(html);
        const text = $("body").text().replace(/\s+/g, " ").slice(0, 2000);

        // ✅ AI call with fallback
        let parsed;

        try {
            const aiResponse = await axios.post(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                    model: "openai/gpt-3.5-turbo",
                    messages: [
                        {
                            role: "user",
                            content: `
Ad:
${ad}

Landing Page Content:
${text}

Image attached: ${image ? "YES" : "NO"}

Return ONLY JSON:
{
  "headline": "...",
  "cta": "...",
  "body": "..."
}
              `,
                        },
                    ],
                },
                {
                    headers: {
                        Authorization: `Bearer ${process.env.API_KEY}`,
                        "Content-Type": "application/json",
                    },
                }
            );

            let output = aiResponse.data.choices[0].message.content;
            output = output.replace(/```json|```/g, "").trim();

            parsed = JSON.parse(output);

        } catch (err) {
            console.log("AI ERROR:", err.message);

            parsed = {
                headline: "🔥 Special Offer Just for You",
                cta: "Shop Now",
                body: "Discover amazing deals tailored for you.",
            };
        }

        res.json({
            result: parsed,
            html: html,
        });

    } catch (err) {
        console.error("SERVER ERROR:", err.message);

        res.json({
            result: {
                headline: "Fallback Headline",
                cta: "Click Here",
                body: "Something went wrong, but here is fallback content.",
            },
            html: "<html><body><h1>Fallback Page</h1></body></html>",
        });
    }
});

app.listen(5000, () =>
    console.log("🚀 Server running on http://localhost:5000")
);