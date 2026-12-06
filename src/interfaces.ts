export type OpenNoteLocation = "none" | "current" | "tab" | "split";

export interface PodcastNoteSettings {
  podcastTemplate: string;
  atCursor: boolean;
  fileName: string;
  folder: string;
  templatePath: string;
  openNewNote: OpenNoteLocation;
}

export interface PodcastTextURL {
  url: string;
  alias: string;
  markdown: string;
}

export interface Podcast {
  title: string;
  podcastName: string;
  desc: string;
  imageLink: string;
  showNotes: string;
  episodeDate: string;
  date: string;
  url: string;
}

export interface PodcastNote {
  title: string;
  podcastName: string;
  content: string;
}
