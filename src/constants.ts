import { PodcastNoteSettings, Podcast, OpenNoteLocation } from "./interfaces";

export const DEFAULT_SETTINGS: PodcastNoteSettings = {
  podcastTemplate:
    "---\ntags: [Podcast]\ndate: {{Date}}\n---\n# {{Title}}\n![]({{ImageURL}})\n## Description:\n{{Description}}\n-> [Podcast Link]({{PodcastURL}})\n\n## Notes:\n",
  atCursor: false,
  fileName: "{{Title}} - Notes",
  folder: "",
  templatePath: "",
  openNewNote: "tab",
};

export const OPEN_NOTE_LOCATIONS: Record<OpenNoteLocation, string> = {
  none: "Don't open",
  current: "Current tab",
  tab: "New tab",
  split: "Split pane",
};

export const HOSTS = {
  spotify: "open.spotify.com",
  apple: "podcasts.apple.com",
  google: "podcasts.google.com",
  pocketcasts: "pca.st",
  airr: "www.airr.io",
  overcast: "overcast.fm",
  castbox: "castbox.fm",
  castro: "castro.fm",
  youtube: "youtube.com",
  addict: "podcastaddict.com",
};

export const DEFAULT_PODCAST: Podcast = {
  date: "",
  title: "Title not found",
  podcastName: "",
  desc: "Description not found",
  imageLink: "",
  showNotes: "",
  episodeDate: "",
  url: "",
};

export enum NoteCreationMethod {
  NewNote,
  AddAtCursor,
}
