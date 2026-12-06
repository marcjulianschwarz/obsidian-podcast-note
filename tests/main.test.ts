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
  const openFile = vi.fn();
  const app = {
    workspace: {
      getActiveViewOfType: () => (editor ? { editor } : null),
      getLeaf: vi.fn(() => ({ openFile })),
    },
    vault: {
      getAbstractFileByPath: vi.fn(() => null),
      create: vi.fn(async (path: string) => ({
        path,
        basename: path.split("/").pop()!.replace(/\.md$/, ""),
      })),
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
  return { plugin, app, openFile };
};

const makeMenu = () => {
  const item = {
    setTitle: vi.fn().mockReturnThis(),
    setIcon: vi.fn().mockReturnThis(),
    onClick: vi.fn().mockReturnThis(),
  };
  const menu = { addItem: vi.fn((cb: (i: typeof item) => void) => cb(item)) };
  return { menu, item };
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

describe("addPodcastMenuItem", () => {
  it.each([
    "https://overcast.fm/+abc",
    "Listen to this episode https://pca.st/episode/1",
  ])("adds a menu item for %j", (text) => {
    // given
    const { plugin } = makePlugin(undefined);
    const { menu, item } = makeMenu();

    // when
    plugin.addPodcastMenuItem(menu as any, text);

    // then
    expect(item.setTitle).toHaveBeenCalledWith("Create podcast note");
  });

  it.each(["https://unknown.com/x", "no link at all", ""])(
    "adds no menu item for %j",
    (text) => {
      // given
      const { plugin } = makePlugin(undefined);
      const { menu } = makeMenu();

      // when
      plugin.addPodcastMenuItem(menu as any, text);

      // then
      expect(menu.addItem).not.toHaveBeenCalled();
    },
  );
});

describe("createPodcastNoteFromLink", () => {
  it("creates the podcast note and opens it", async () => {
    // given
    const { plugin, app, openFile } = makePlugin(undefined);

    // when
    await plugin.createPodcastNoteFromLink("https://overcast.fm/+abc");

    // then
    expect(app.vault.create).toHaveBeenCalledWith(
      "Podcasts/Episode One - Notes.md",
      "# Episode One",
    );
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: "Podcasts/Episode One - Notes.md" }),
      { active: true },
    );
  });

  it("creates no note when the page cannot be loaded", async () => {
    // given
    vi.mocked(request).mockRejectedValue(new Error("offline"));
    const { plugin, app, openFile } = makePlugin(undefined);

    // when
    await plugin.createPodcastNoteFromLink("https://overcast.fm/+abc");

    // then
    expect(app.vault.create).not.toHaveBeenCalled();
    expect(openFile).not.toHaveBeenCalled();
  });

  it("opens nothing when the note cannot be created", async () => {
    // given
    const { plugin, app, openFile } = makePlugin(undefined);
    app.vault.create.mockRejectedValue(new Error("Folder does not exist"));

    // when
    await plugin.createPodcastNoteFromLink("https://overcast.fm/+abc");

    // then
    expect(openFile).not.toHaveBeenCalled();
  });
});

describe("openPodcastNote", () => {
  it.each([
    ["current", false],
    ["tab", "tab"],
    ["split", "split"],
  ] as const)("opens the note for the setting %s", async (location, leafType) => {
    // given
    const { plugin, app, openFile } = makePlugin(undefined);
    plugin.settings.openNewNote = location;
    const file = { path: "Podcasts/Episode.md" } as any;

    // when
    await plugin.openPodcastNote(file);

    // then
    expect(app.workspace.getLeaf).toHaveBeenCalledWith(leafType);
    expect(openFile).toHaveBeenCalledWith(file, { active: true });
  });

  it("does not open the note for the setting none", async () => {
    // given
    const { plugin, openFile } = makePlugin(undefined);
    plugin.settings.openNewNote = "none";

    // when
    await plugin.openPodcastNote({ path: "Podcasts/Episode.md" } as any);

    // then
    expect(openFile).not.toHaveBeenCalled();
  });

  it("opens a note created with the modal command", async () => {
    // given
    const { plugin, openFile } = makePlugin(makeEditor());

    // when
    await plugin.newPodcastNote(
      "https://overcast.fm/+abc",
      NoteCreationMethod.NewNote,
    );

    // then
    expect(openFile).toHaveBeenCalledOnce();
  });
});

describe("loadSettings", () => {
  it.each([
    ["an unknown value", { openNewNote: "window" }],
    ["an inherited object key", { openNewNote: "toString" }],
    ["no value", {}],
  ])("uses a new tab for %s", async (_case, data) => {
    // given
    const { plugin } = makePlugin(undefined);
    (plugin as any).loadData = async () => data;

    // when
    await plugin.loadSettings();

    // then
    expect(plugin.settings.openNewNote).toBe("tab");
  });

  it("keeps a known value", async () => {
    // given
    const { plugin } = makePlugin(undefined);
    (plugin as any).loadData = async () => ({ openNewNote: "split" });

    // when
    await plugin.loadSettings();

    // then
    expect(plugin.settings.openNewNote).toBe("split");
  });
});
