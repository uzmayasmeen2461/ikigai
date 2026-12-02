import test from "node:test";
import assert from "node:assert/strict";
import { parseStudioPost, sendStudioPost } from "../app/lib/studioMedia.mjs";

const photo = "data:image/jpeg;base64,/9j/AA==";
const base = { format: "carousel", channel: "instagram", caption: "", attemptId: "12345678-1234-1234-1234-123456789abc", photos: [photo, photo] };

test("validates file count, rejects external URLs and blocks Facebook Stories", () => {
    assert.equal(parseStudioPost(base), base);
    assert.equal(parseStudioPost({ ...base, photos: [photo] }), null);
    assert.equal(parseStudioPost({ ...base, photos: [photo, "https://example.com/image.jpg"] }), null);
    assert.equal(parseStudioPost({ ...base, format: "story", channel: "facebook", photos: [photo] }), null);
});

for (const [channel, format, path] of [["instagram", "carousel", "12/media_publish"], ["instagram", "story", "12/media_publish"], ["facebook", "carousel", "12/feed"]]) {
    test(`${channel} ${format} submits only after preparation`, async () => {
        const calls = [];
        const id = await sendStudioPost({
            channel, format, accountId: "12", urls: format === "story" ? ["one"] : ["one", "two"], caption: "",
            graph: async (endpoint, body) => { calls.push({ endpoint, body }); return { id: String(calls.length) }; },
            waitUntilReady: async () => {},
            beforePublish: () => calls.push({ endpoint: "submit" }),
        });
        assert.ok(id);
        assert.equal(calls.at(-2).endpoint, "submit");
        assert.equal(calls.at(-1).endpoint, path);
        if (format === "story") assert.equal(calls[0].body.media_type, "STORIES");
        if (channel === "facebook") assert.deepEqual(JSON.parse(calls.at(-1).body.attached_media), [{ media_fbid: "1" }, { media_fbid: "2" }]);
        if (channel === "instagram" && format === "carousel") assert.equal(calls[2].body.children, "1,2");
    });
}

test("processing failure never reaches Instagram publication", async () => {
    await assert.rejects(sendStudioPost({
        channel: "instagram", format: "story", accountId: "12", urls: ["one"],
        graph: async () => ({ id: "1" }), waitUntilReady: async () => { throw new Error("processing failed"); },
        beforePublish: () => assert.fail("must not submit"),
    }), /processing failed/);
});
