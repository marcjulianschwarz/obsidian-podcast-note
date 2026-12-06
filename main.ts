import {
  App,
  MarkdownView,
  Menu,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
} from "obsidian";

import { OpenNoteLocation, PodcastNoteSettings } from "./src/interfaces";
import {
  DEFAULT_SETTINGS,
  NoteCreationMethod,
  OPEN_NOTE_LOCATIONS,
} from "./src/constants";
import { PodcastParser } from "./src/PodcastParser";
import { NoteCreator } from "./src/NoteCreator";

export default class PodcastNote extends Plugin {
  settings: PodcastNoteSettings = DEFAULT_SETTINGS;

  async onload() {
    console.log("loading plugin PodcastNote");
    await this.loadSettings();

    this.addSettingTab(new PodcastNoteSettingTab(this.app, this));

    this.addCommand({
      id: "add-podcast-note",
      name: "Add Podcast Note",

      checkCallback: (checking: boolean) => {
        let leaf = this.app.workspace.activeLeaf;
        if (leaf) {
          if (!checking) {
            new PodcastNoteModal(this.app, this).open();
          }
          return true;
        }
        return false;
      },
    });

    this.addCommand({
      id: "add-podcast-notes-from-selection",
      name: "Add Podcast Notes from selection",

      editorCallback: () => {
        this.createPodcastNotesFromSelection();
      },
    });

    this.registerEvent(
      // @ts-ignore: the share menu of the mobile app is not in the public API
      this.app.workspace.on("receive-text-menu", (menu: Menu, text: string) =>
        this.addPodcastMenuItem(menu, text),
      ),
    );

    this.registerEvent(
      this.app.workspace.on("url-menu", (menu, url) =>
        this.addPodcastMenuItem(menu, url),
      ),
    );
  }

  onunload() {
    console.log("unloading plugin PodcastNote");
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    // An unknown value from data.json falls back to the default
    if (!Object.keys(OPEN_NOTE_LOCATIONS).includes(this.settings.openNewNote)) {
      this.settings.openNewNote = DEFAULT_SETTINGS.openNewNote;
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getEditor() {
    let mdView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (mdView) {
      return mdView.editor;
    }
  }

  async getTemplate() {
    if (this.settings.templatePath != "") {
      let path = this.settings.templatePath;
      if (!path.endsWith(".md")) {
        path += ".md";
      }
      let file = this.app.metadataCache.getFirstLinkpathDest(path, "");
      if (file) {
        return await this.app.vault.read(file);
      }
    }
    return this.settings.podcastTemplate;
  }

  async newPodcastNote(url: string, method: NoteCreationMethod) {
    let template = await this.getTemplate();
    let parser = new PodcastParser(template);

    new Notice("Loading Podcast Info");

    if (parser.isPodcastURLSupported(url)) {
      let podcastNote = await parser.getPodcastNote(url);

      let nc = new NoteCreator(this.app, this.settings.fileName);

      switch (method) {
        case NoteCreationMethod.NewNote:
          try {
            let file = await nc.createPodcastNote(
              podcastNote,
              this.settings.folder,
            );
            await this.openPodcastNote(file);
          } catch (error) {
            new Notice("Could not create podcast note: " + error);
          }
          break;
        case NoteCreationMethod.AddAtCursor:
          let editor = this.getEditor();
          if (editor) {
            nc.addPodcastAtCursor(podcastNote, editor);
          } else {
            new Notice("You have to be in the editor to do this.");
          }
          break;
      }
    }
  }

  async openPodcastNote(file: TFile) {
    let location = this.settings.openNewNote;
    if (location == "none") {
      return;
    }
    let leaf = this.app.workspace.getLeaf(location == "current" ? false : location);
    await leaf.openFile(file, { active: true });
  }

  addPodcastMenuItem(menu: Menu, text: string) {
    let links = new PodcastParser("").getSupportedPodcastURLs(text);
    if (links.length == 0) {
      return;
    }
    menu.addItem((item) =>
      item
        .setTitle("Create podcast note")
        .setIcon("podcast")
        .onClick(() => this.createPodcastNoteFromLink(links[0].url)),
    );
  }

  async createPodcastNoteFromLink(url: string) {
    let parser = new PodcastParser(await this.getTemplate());

    new Notice("Loading Podcast Info");

    let podcastNote = await parser.getPodcastNote(url);
    // An empty title means the page could not be loaded
    if (!podcastNote.title) {
      return;
    }
    let nc = new NoteCreator(this.app, this.settings.fileName);
    try {
      let file = await nc.createPodcastNote(podcastNote, this.settings.folder);
      await this.openPodcastNote(file);
    } catch (error) {
      new Notice("Could not create podcast note: " + error);
    }
  }

  async createPodcastNotesFromSelection() {
    let template = await this.getTemplate();
    let editor = this.getEditor();
    let parser = new PodcastParser(template);

    new Notice("Loading Podcast Info");

    if (editor) {
      let selection = editor.getSelection();
      let links = parser.getPodcastURLsFromSelection(selection);
      let nc = new NoteCreator(this.app, this.settings.fileName);

      for (let link of links) {
        if (parser.isPodcastURLSupported(link.url)) {
          let podcastNote = await parser.getPodcastNote(link.url);
          try {
            let file = await nc.createPodcastNote(
              podcastNote,
              this.settings.folder,
            );
            selection = selection.replace(
              link.markdown,
              "[[" + file.basename + link.alias + "]]",
            );
          } catch (error) {
            new Notice("Could not create podcast note: " + error);
          }
        }
      }
      editor.replaceSelection(selection);
    } else {
      new Notice("You have to be in the editor to do this.");
    }
  }
}

class PodcastNoteModal extends Modal {
  plugin: PodcastNote;

  constructor(app: App, plugin: PodcastNote) {
    super(app);
    this.plugin = plugin;
  }

  onOpen() {
    let { contentEl } = this;
    contentEl.createEl("h3", { text: "Enter podcast URL:" });
    let input = contentEl.createEl("input", { type: "text" });
    contentEl.createEl("br");
    contentEl.createEl("br");
    let button = contentEl.createEl("button", { text: "Add Podcast Note" });

    button.addEventListener("click", () => {
      let url = input.value;
      if (this.plugin.settings.atCursor) {
        this.plugin.newPodcastNote(url, NoteCreationMethod.AddAtCursor);
      } else {
        this.plugin.newPodcastNote(url, NoteCreationMethod.NewNote);
      }
      this.close();
    });
  }

  onClose() {
    let { contentEl } = this;
    contentEl.empty();
  }
}

class PodcastNoteSettingTab extends PluginSettingTab {
  plugin: PodcastNote;

  constructor(app: App, plugin: PodcastNote) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    let { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Settings for Podcast Note" });

    new Setting(containerEl)
      .setName("Template")
      .setDesc(
        "Define your own template. Available placeholders are: {{Title}}, {{PodcastName}}, {{ImageURL}}, {{Description}}, {{ShowNotes}}, {{EpisodeDate}}, {{PodcastURL}}, {{Date}}, {{Timestamp}}",
      )
      .addTextArea((textarea) => {
        textarea
          .setValue(this.plugin.settings.podcastTemplate)
          .onChange(async () => {
            this.plugin.settings.podcastTemplate = textarea.getValue();
            await this.plugin.saveSettings();
          });
        textarea.inputEl.rows = 10;
        textarea.inputEl.cols = 35;
      });

    new Setting(containerEl)
      .setName("Template File")
      .setDesc(
        "Define your own template in a .md file. Enter the path here (relative to vault)",
      )
      .addTextArea((textarea) =>
        textarea
          .setValue(this.plugin.settings.templatePath)
          .setPlaceholder("path/to/template")
          .onChange(async () => {
            this.plugin.settings.templatePath = textarea.getValue();
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Folder")
      .setDesc("New Podcast Notes will be saved here (default: Vault folder)")
      .addTextArea((textarea) =>
        textarea
          .setValue(this.plugin.settings.folder)
          .setPlaceholder("example: Podcasts")
          .onChange(async () => {
            this.plugin.settings.folder = textarea.getValue();
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Filename template")
      .setDesc(
        'Filename template when "New note" is selected. Available placeholders are {{Title}}, {{PodcastName}}, {{Timestamp}}, {{Date}}',
      )
      .addTextArea((textarea) =>
        textarea.setValue(this.plugin.settings.fileName).onChange(async () => {
          this.plugin.settings.fileName = textarea.getValue();
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Open new note")
      .addDropdown((dropdown) =>
        dropdown
          .addOptions(OPEN_NOTE_LOCATIONS)
          .setValue(this.plugin.settings.openNewNote)
          .onChange(async (value) => {
            this.plugin.settings.openNewNote = value as OpenNoteLocation;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Insert at cursor")
      .setDesc("Insert podcast note at cursor (default: create new note)")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.atCursor).onChange(async () => {
          this.plugin.settings.atCursor = toggle.getValue();
          await this.plugin.saveSettings();
        }),
      );

    containerEl.createEl("hr");
    containerEl.createEl("p", { text: "Supported podcast services:" });
    let ul = containerEl.createEl("ul");
    ul.createEl("li", { text: "Apple" });
    ul.createEl("li", { text: "Spotify" });
    ul.createEl("li", { text: "Google" });
    ul.createEl("li", { text: "Pocket Casts" });
    ul.createEl("li", { text: "Airr" });
    ul.createEl("li", { text: "Overcast" });
    ul.createEl("li", { text: "Castro" });
    ul.createEl("li", { text: "Podcast Addict" });
    ul.createEl("li", { text: "YouTube" });
  }
}
