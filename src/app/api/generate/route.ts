import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { redactSensitiveError, verifyServerAuth } from "@/lib/ai/serverAuth";

const MAX_TITLE_LENGTH = 300;

export async function POST(req: Request) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.ok) {
      return auth.response;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "AI generation service is not configured" },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawTitle = body?.title;

    if (typeof rawTitle !== "string" || !rawTitle.trim()) {
      return NextResponse.json(
        { error: "Title is required to generate content." },
        { status: 400 }
      );
    }

    const title = rawTitle.trim();
    if (title.length > MAX_TITLE_LENGTH) {
      return NextResponse.json(
        { error: `Title exceeds maximum length of ${MAX_TITLE_LENGTH} characters.` },
        { status: 400 }
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey.trim());
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      tools: [
        {
          googleSearch: {},
        } as any,
      ],
    });

    const prompt = `Write a comprehensive, engaging, and detailed blog post or article about:"${title}".
 
 Requirements:
 - Perform a deep search on the internet to provide accurate, up-to-date information, facts, or recent developments related to the topic.
 - Structure the content well with clear headings (H2, H3), paragraphs, and bullet points if appropriate.
 - Format the response completely in HTML tags (e.g., <h2>, <p>, <ul>, <li>, <strong>).
 - Do NOT wrap the HTML in markdown code blocks like \`\`\`html. Just return the raw HTML string directly.
 - Make the content highly readable and ready to be inserted directly into a rich text editor.
 `;

    const result = await model.generateContent(prompt);
    const response = result.response;
    const text = response.text();

    return NextResponse.json({ content: text });
  } catch (error: unknown) {
    console.error("Error generating AI content:", redactSensitiveError(error));
    return NextResponse.json(
      { error: "Something went wrong while generating content." },
      { status: 500 }
    );
  }
}
