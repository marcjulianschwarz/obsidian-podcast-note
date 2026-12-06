import { Editor, Notice, App, TFile, normalizePath } from "obsidian";
import { PodcastNote } from "./interfaces";

export class NoteCreator {
  app: App;
  filenameTemplate: string;

  constructor(app: App, filenameTemplate: string) {
    this.app = app;
    this.filenameTemplate = filenameTemplate;
  }

  addPodcastAtCursor(podcast: PodcastNote, editor: Editor) {
    let currentLine = editor.getCursor();
    editor.replaceRange(podcast.content, currentLine, currentLine);
  }

  applyFileNameTemplate(podcast: PodcastNote) {
    return this.filenameTemplate
      .replace(/{{Title}}/g, podcast.title)
      .replace(/{{PodcastName}}/g, podcast.podcastName)
      .replace(/{{Timestamp}}/g, Date.now().toString())
      .replace(/{{Date}}/g, window.moment().format("YYYY-MM-DD"))
      .replace(/[\\/:"*?<>|]*/g, "");
  }

  async createPodcastNote(podcast: PodcastNote, folder: string) {
    let fileName = this.applyFileNameTemplate(podcast);
    let path = normalizePath(folder + "/" + fileName + ".md");

    // An existing note is kept, not overwritten
    let existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      return existing;
    }
    return await this.app.vault.create(path, podcast.content);
  }
}
