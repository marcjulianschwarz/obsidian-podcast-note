import { describe, it, expect, beforeEach, vi } from "vitest";
import { NoteCreator } from "../src/NoteCreator";

(globalThis as any).window = { moment: () => ({ format: () => "2024-01-15" }) };

const mockApp = {} as any;

describe("NoteCreator", () => {
  let nc: NoteCreator;

  beforeEach(() => {
    nc = new NoteCreator(mockApp, "{{Title}} - Notes");
  });

  describe("applyFileNameTemplate", () => {
    const podcast = {
      title: "My Episode",
      podcastName: "My Show",
      content: "",
    };

    it("replaces {{Title}}", () => {
      nc = new NoteCreator(mockApp, "{{Title}} - Notes");
      expect(nc.applyFileNameTemplate(podcast)).toBe("My Episode - Notes");
    });

    it("replaces {{PodcastName}}", () => {
      nc = new NoteCreator(mockApp, "{{PodcastName}} - {{Title}}");
      expect(nc.applyFileNameTemplate(podcast)).toBe("My Show - My Episode");
    });

    it("replaces {{Date}}", () => {
      nc = new NoteCreator(mockApp, "{{Date}} - {{Title}}");
      expect(nc.applyFileNameTemplate(podcast)).toBe("2024-01-15 - My Episode");
    });

    it("replaces {{Timestamp}} with a numeric string", () => {
      nc = new NoteCreator(mockApp, "{{Timestamp}}");
      expect(nc.applyFileNameTemplate(podcast)).toMatch(/^\d+$/);
    });

    it("strips illegal filename characters", () => {
      nc = new NoteCreator(mockApp, "{{Title}}");
      const illegalPodcast = {
        title: 'bad/name:with*chars?"<>|',
        podcastName: "",
        content: "",
      };
      const result = nc.applyFileNameTemplate(illegalPodcast);
      expect(result).not.toMatch(/[/:"*?<>|]/);
    });
  });
});

describe("createPodcastNote", () => {
  it("creates the note in the folder and returns the file name", () => {
    // given
    const create = vi.fn();
    const nc = new NoteCreator({ vault: { create } } as any, "{{Title}} - Notes");

    // when
    const fileName = nc.createPodcastNote(
      { title: "My Episode", podcastName: "", content: "# My Episode" },
      "Podcasts",
    );

    // then
    expect(fileName).toBe("My Episode - Notes");
    expect(create).toHaveBeenCalledWith(
      "Podcasts/My Episode - Notes.md",
      "# My Episode",
    );
  });
});

describe("addPodcastAtCursor", () => {
  it("inserts the note content at the cursor", () => {
    // given
    const cursor = { line: 3, ch: 0 };
    const editor = { getCursor: () => cursor, replaceRange: vi.fn() };
    const nc = new NoteCreator(mockApp, "{{Title}}");

    // when
    nc.addPodcastAtCursor(
      { title: "t", podcastName: "", content: "content" },
      editor as any,
    );

    // then
    expect(editor.replaceRange).toHaveBeenCalledWith("content", cursor, cursor);
  });
});
