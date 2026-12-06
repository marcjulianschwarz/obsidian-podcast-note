export const Notice = class {
  constructor(_msg: string) {}
};
export const htmlToMarkdown = (html: string) => html;
export const request = async (_opts: unknown) => "";

export class Plugin {
  app: unknown;
  constructor(app: unknown, _manifest: unknown) {
    this.app = app;
  }
}
export class Modal {}
export class PluginSettingTab {}
export class Setting {}
export class MarkdownView {}
export class TFile {
  path = "";
  basename = "";
}
export const normalizePath = (path: string) => path.replace(/^\/+/, "");
