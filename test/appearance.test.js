import assert from "node:assert/strict";
import test from "node:test";
import { latestAppearance, normalizeAppearance } from "../js/funciones/appearance.js";
import { mergeBackupAppearance } from "../lib/backup.js";

const dark = { mode: "dark", updatedAt: 20 };
const light = { mode: "light", updatedAt: 10 };
const system = { mode: "system", updatedAt: 0 };
const organization = { folders: [{ id: "sample" }], categories: [] };

function githubFile(data) {
    return { sha: "current-sha", encoding: "base64", content: Buffer.from(JSON.stringify(data)).toString("base64") };
}

test("appearance accepts the three themes and rejects malformed restored values", () => {
    for (const appearance of [dark, light, system]) {
        assert.deepEqual(normalizeAppearance(appearance), appearance);
    }
    for (const appearance of [null, { mode: "invalid", updatedAt: 20 }, { mode: "dark", updatedAt: -1 }, { mode: "light" }]) {
        assert.equal(normalizeAppearance(appearance), null);
    }
});

test("theme conflicts pick the newest value independent of sync direction", () => {
    assert.deepEqual(latestAppearance(dark, light), dark);
    assert.deepEqual(latestAppearance(light, dark), dark);
    const tie = { mode: "light", updatedAt: dark.updatedAt };
    assert.deepEqual(latestAppearance(tie, dark), latestAppearance(dark, tie));
});

test("writing an organization backup preserves a newer theme and accepts legacy backups", async () => {
    assert.deepEqual(await mergeBackupAppearance(organization, githubFile(organization)), organization);
    assert.deepEqual(
        await mergeBackupAppearance({ ...organization, appearance: light }, githubFile(organization)),
        { ...organization, appearance: light }
    );
    const current = githubFile({ ...organization, appearance: dark });
    for (const incoming of [undefined, light, system, { mode: "invalid", updatedAt: 500 }]) {
        assert.deepEqual(await mergeBackupAppearance({ ...organization, appearance: incoming }, current),
            { ...organization, appearance: dark });
    }
    const newer = { mode: "system", updatedAt: 30 };
    assert.deepEqual(await mergeBackupAppearance({ ...organization, appearance: newer }, current),
        { ...organization, appearance: newer });
});

test("organized backups returned without inline contents keep the current theme", async (t) => {
    const url = "https://api.github.com/repos/example/backup/contents/transcripts/_taxonomy.json";
    t.mock.method(globalThis, "fetch", async (requestedUrl, options) => {
        assert.equal(requestedUrl, url);
        assert.equal(options.headers.Accept, "application/vnd.github.raw+json");
        return Response.json({ ...organization, appearance: dark });
    });
    assert.deepEqual(await mergeBackupAppearance(organization, { sha: "current-sha" }, url),
        { ...organization, appearance: dark });
});
