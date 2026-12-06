import assert from "node:assert/strict";
import test from "node:test";
import { formatChunkWithAI, generateMetaWithAI } from "../lib/ai-processing.js";

const spanish = "Hola, esta es la transcripción original. Aquí empieza otra idea.";
const arabic = "مرحبًا، هذا هو النص الأصلي. وهنا تبدأ فكرة أخرى.";
const spanishWithParagraphs = spanish.replace(" Aquí", "\n\nAquí");

function mockProviders(t, output, googleParts = [{ text: output }]) {
    process.env.OPENROUTER_API_KEY = "test-key-openrouter";
    process.env.GOOGLE_AI_STUDIO_API_KEY = "test-key-google";
    t.mock.method(globalThis, "fetch", async (url) => {
        if (String(url).startsWith("https://openrouter.ai/")) {
            return Response.json({ choices: [{ message: { content: output } }] });
        }
        assert.match(String(url), /^https:\/\/generativelanguage\.googleapis\.com\//);
        return Response.json({ candidates: [{ content: { parts: googleParts } }] });
    });
}

for (const preference of ["openrouter", "google"]) {
    test(`${preference} cannot replace the original transcript with a translation`, async (t) => {
        mockProviders(t, arabic);
        assert.equal(await formatChunkWithAI(spanish, { preference }), spanish);
    });
}

test("formatting can add paragraphs without changing the source text", async (t) => {
    mockProviders(t, spanishWithParagraphs);
    assert.equal(await formatChunkWithAI(spanish, {}), spanishWithParagraphs);
});

test("changes to source punctuation or words are discarded", async (t) => {
    mockProviders(t, spanish.replace("Hola,", "Saludos"));
    assert.equal(await formatChunkWithAI(spanish, {}), spanish);
});

test("original Arabic remains eligible for paragraph formatting", async (t) => {
    const formatted = arabic.replace(" وهنا", "\n\nوهنا");
    mockProviders(t, formatted);
    assert.equal(await formatChunkWithAI(arabic, {}), formatted);
});

test("Gemini thought parts are excluded and final text parts stay in order", async (t) => {
    mockProviders(t, spanishWithParagraphs, [
        { text: arabic, thought: true },
        { text: "Hola, esta es la transcripción original.\n\n" },
        { text: "Aquí empieza otra idea." }
    ]);
    assert.equal(await formatChunkWithAI(spanish, { preference: "google" }), spanishWithParagraphs);
});

test("Arabic titles and summaries are rejected when their source has no Arabic text", async (t) => {
    mockProviders(t, JSON.stringify({ title: arabic, summary: arabic }));
    await assert.rejects(generateMetaWithAI(spanish, {}), /idioma/);
});

test("a valid title and summary in the source language are accepted", async (t) => {
    const metadata = { title: "Texto original", summary: "Un resumen breve." };
    mockProviders(t, JSON.stringify(metadata));
    assert.deepEqual(await generateMetaWithAI(spanish, {}), metadata);
});
