import { describe, it, expect, beforeEach, vi } from "vitest";
import { TFile } from "obsidian";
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
  const note = { title: "My Episode", podcastName: "", content: "# My Episode" };

  it("creates the note in the folder and returns the file", async () => {
    // given
    const created = new TFile();
    const create = vi.fn(async () => created);
    const vault = { create, getAbstractFileByPath: () => null };
    const nc = new NoteCreator({ vault } as any, "{{Title}} - Notes");

    // when
    const file = await nc.createPodcastNote(note, "Podcasts");

    // then
    expect(file).toBe(created);
    expect(create).toHaveBeenCalledWith(
      "Podcasts/My Episode - Notes.md",
      "# My Episode",
    );
  });

  it("creates the note in the vault root when no folder is set", async () => {
    // given
    const create = vi.fn(async () => new TFile());
    const vault = { create, getAbstractFileByPath: () => null };
    const nc = new NoteCreator({ vault } as any, "{{Title}}");

    // when
    await nc.createPodcastNote(note, "");

    // then
    expect(create).toHaveBeenCalledWith("My Episode.md", "# My Episode");
  });

  it("returns an existing note without creating it", async () => {
    // given
    const existing = new TFile();
    const create = vi.fn();
    const vault = { create, getAbstractFileByPath: () => existing };
    const nc = new NoteCreator({ vault } as any, "{{Title}}");

    // when
    const file = await nc.createPodcastNote(note, "Podcasts");

    // then
    expect(file).toBe(existing);
    expect(create).not.toHaveBeenCalled();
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
