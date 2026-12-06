// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { request } from "obsidian";
import PodcastNote from "../main";
import { DEFAULT_SETTINGS, NoteCreationMethod } from "../src/constants";

vi.mock("obsidian", async (importOriginal) => ({
  ...(await importOriginal<typeof import("obsidian")>()),
  request: vi.fn(),
}));

const PAGE =
  '<meta name="og:title" content="Episode One">' +
  '<meta name="og:description" content="Desc">';

const makeEditor = (selection = "") => ({
  getSelection: () => selection,
  replaceSelection: vi.fn(),
  getCursor: () => ({ line: 0, ch: 0 }),
  replaceRange: vi.fn(),
});

const makePlugin = (
  editor: ReturnType<typeof makeEditor> | undefined,
  templateFile = "",
) => {
  const app = {
    workspace: {
      getActiveViewOfType: () => (editor ? { editor } : null),
    },
    vault: {
      create: vi.fn(),
      read: vi.fn(async () => templateFile),
    },
    metadataCache: {
      getFirstLinkpathDest: vi.fn((path: string) => ({ path })),
    },
  };
  const plugin = new PodcastNote(app as any, {} as any);
  plugin.settings = {
    ...DEFAULT_SETTINGS,
    podcastTemplate: "# {{Title}}",
    folder: "Podcasts",
  };
  return { plugin, app };
};

beforeEach(() => {
  (window as any).moment = () => ({ format: () => "2024-01-15" });
  vi.mocked(request).mockReset().mockResolvedValue(PAGE);
});

describe("newPodcastNote", () => {
  it("creates a new note for a supported url", async () => {
    // given
    const { plugin, app } = makePlugin(makeEditor());

    // when
    await plugin.newPodcastNote(
      "https://overcast.fm/+abc",
      NoteCreationMethod.NewNote,
    );

    // then
    expect(app.vault.create).toHaveBeenCalledWith(
      "Podcasts/Episode One - Notes.md",
      "# Episode One",
    );
  });

  it("inserts the note at the cursor", async () => {
    // given
    const editor = makeEditor();
    const { plugin, app } = makePlugin(editor);

    // when
    await plugin.newPodcastNote(
      "https://overcast.fm/+abc",
      NoteCreationMethod.AddAtCursor,
    );

    // then
    expect(editor.replaceRange).toHaveBeenCalledWith(
      "# Episode One",
      { line: 0, ch: 0 },
      { line: 0, ch: 0 },
    );
    expect(app.vault.create).not.toHaveBeenCalled();
  });

  it("does nothing for an unsupported url", async () => {
    // given
    const { plugin, app } = makePlugin(makeEditor());

    // when
    await plugin.newPodcastNote(
      "https://unknown.com/episode",
      NoteCreationMethod.NewNote,
    );

    // then
    expect(request).not.toHaveBeenCalled();
    expect(app.vault.create).not.toHaveBeenCalled();
  });
});

describe("getTemplate", () => {
  it("returns the template of the settings when no template file is set", async () => {
    const { plugin } = makePlugin(makeEditor());

    expect(await plugin.getTemplate()).toBe("# {{Title}}");
  });

  it("reads the template file and adds the .md extension", async () => {
    // given
    const { plugin, app } = makePlugin(makeEditor(), "from file {{Title}}");
    plugin.settings.templatePath = "Templates/Podcast";

    // when
    const template = await plugin.getTemplate();

    // then
    expect(app.metadataCache.getFirstLinkpathDest).toHaveBeenCalledWith(
      "Templates/Podcast.md",
      "",
    );
    expect(template).toBe("from file {{Title}}");
  });
});

describe("createPodcastNotesFromSelection", () => {
  it("replaces supported links in the selection with links to new notes", async () => {
    // given
    const editor = makeEditor(
      "- [Ep](https://overcast.fm/+abc)\n- https://overcast.fm/+def\n- [Other](https://unknown.com/x)",
    );
    const { plugin, app } = makePlugin(editor);

    // when
    await plugin.createPodcastNotesFromSelection();

    // then
    expect(app.vault.create).toHaveBeenCalledTimes(2);
    expect(editor.replaceSelection).toHaveBeenCalledWith(
      "- [[Episode One - Notes|Ep]]\n- [[Episode One - Notes]]\n- [Other](https://unknown.com/x)",
    );
  });

  it("changes nothing when no editor is active", async () => {
    // given
    const { plugin, app } = makePlugin(undefined);

    // when
    await plugin.createPodcastNotesFromSelection();

    // then
    expect(app.vault.create).not.toHaveBeenCalled();
  });
});
