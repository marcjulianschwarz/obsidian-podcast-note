// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { request } from "obsidian";
import { PodcastParser } from "../src/PodcastParser";
import { DEFAULT_PODCAST } from "../src/constants";

vi.mock("obsidian", async (importOriginal) => ({
  ...(await importOriginal<typeof import("obsidian")>()),
  request: vi.fn(),
}));

const TEMPLATE = "# {{Title}}\n{{Description}}\n{{ImageURL}}\n{{PodcastURL}}";

const parseHTML = (html: string) =>
  new DOMParser().parseFromString(html, "text/html");

const ogTags = (attribute: string, prefix = "") =>
  `<meta ${attribute}="og:title" content="${prefix}Title">` +
  `<meta ${attribute}="og:description" content="${prefix}Desc">` +
  `<meta ${attribute}="og:image" content="https://img/${prefix}cover.jpg">`;

beforeEach(() => {
  (window as any).moment = () => ({ format: () => "2024-01-15" });
  vi.mocked(request).mockReset();
});

describe("loadPodcast", () => {
  it.each([
    {
      url: "https://www.airr.io/episode/1",
      html:
        '<meta property="og:title" content="Title">' +
        '<meta name="og:description" content="Desc">' +
        '<meta property="og:image" content="https://img/cover.jpg">',
    },
    { url: "https://overcast.fm/+abc", html: ogTags("name") },
    { url: "https://podcastaddict.com/episode/1", html: ogTags("property") },
    { url: "https://open.spotify.com/episode/1", html: ogTags("property") },
  ])("reads the og meta tags for $url", async ({ url, html }) => {
    const parser = new PodcastParser(TEMPLATE);

    const podcast = await parser.loadPodcast(parseHTML(html), url);

    expect(podcast.title).toBe("Title");
    expect(podcast.desc).toBe("Desc");
    expect(podcast.imageLink).toBe("https://img/cover.jpg");
    expect(podcast.url).toBe(url);
    expect(podcast.date).toBe("2024-01-15");
  });

  it("reads description and artwork of an apple podcast page", async () => {
    // given
    const parser = new PodcastParser(TEMPLATE);
    const root = parseHTML(
      '<meta property="og:title" content="Apple Title">' +
        '<div class="product-hero-desc__section"><p>Apple Desc</p></div>' +
        '<source class="we-artwork__source" srcset="https://img/apple.jpg 1x, https://img/apple2.jpg 2x">',
    );

    // when
    const podcast = await parser.loadPodcast(
      root,
      "https://podcasts.apple.com/episode/1",
    );

    // then
    expect(podcast.title).toBe("Apple Title");
    expect(podcast.desc).toBe("Apple Desc");
    expect(podcast.imageLink).toBe("https://img/apple.jpg");
  });

  it("reads title and description of a youtube page", async () => {
    // given
    const parser = new PodcastParser(TEMPLATE);
    const root = parseHTML(
      '<title>Video Title</title><meta property="og:image" content="https://img/yt.jpg">' +
        '<div id="watch7-content"><meta><meta><meta content="Video Desc"></div>',
    );

    // when
    const podcast = await parser.loadPodcast(
      root,
      "https://www.youtube.com/watch?v=1",
    );

    // then
    expect(podcast.title).toBe("Video Title");
    expect(podcast.desc).toBe("Video Desc");
    expect(podcast.imageLink).toBe("https://img/yt.jpg");
  });

  it("loads the show notes and episode date of a pocket casts page", async () => {
    // given
    vi.mocked(request).mockResolvedValue(
      JSON.stringify({ show_notes: "<p>Notes</p>" }),
    );
    const parser = new PodcastParser(TEMPLATE);
    const root = parseHTML(
      `<head>${ogTags("property")}</head><body>` +
        '<div id="episode_date">Jan 1, 2024</div>' +
        "<script>var EPISODE_UUID = 'abc-123'</script></body>",
    );

    // when
    const podcast = await parser.loadPodcast(root, "https://pca.st/episode/1");

    // then
    expect(request).toHaveBeenCalledWith({
      url: "https://cache.pocketcasts.com/share/episode/show_notes/abc-123",
    });
    expect(podcast.showNotes).toBe("<p>Notes</p>");
    expect(podcast.episodeDate).toBe("Jan 1, 2024");
    expect(podcast.title).toBe("Title");
  });

  it("reads the show notes of a castro page", async () => {
    // given
    const parser = new PodcastParser(TEMPLATE);
    const root = parseHTML(
      ogTags("property") +
        '<div class="co-supertop-castro-show-notes"><p>Castro Notes</p></div>',
    );

    // when
    const podcast = await parser.loadPodcast(root, "https://castro.fm/episode/1");

    // then
    expect(podcast.showNotes).toBe("<p>Castro Notes</p>");
    expect(podcast.title).toBe("Title");
  });

  it("changes an http image link to https", async () => {
    // given
    const parser = new PodcastParser(TEMPLATE);
    const root = parseHTML(
      '<meta property="og:image" content="http://img/cover.jpg">',
    );

    // when
    const podcast = await parser.loadPodcast(
      root,
      "https://podcastaddict.com/episode/1",
    );

    // then
    expect(podcast.imageLink).toBe("https://img/cover.jpg");
  });
});

describe("loadPodcast podcast name", () => {
  it.each([
    {
      host: "spotify",
      url: "https://open.spotify.com/episode/1",
      html: '<meta property="og:description" content="The Daily · Episode">',
    },
    {
      host: "pocket casts",
      url: "https://pca.st/episode/1",
      html: '<a data-testid="podcast-title">The Daily</a>',
    },
    {
      host: "castro",
      url: "https://castro.fm/episode/1",
      html: '<a class="episode-podcast-link">\n  The Daily\n</a>',
    },
    {
      host: "youtube",
      url: "https://www.youtube.com/watch?v=1",
      html: '<span itemprop="author"><link itemprop="name" content="The Daily"></span>',
    },
    {
      host: "apple",
      url: "https://podcasts.apple.com/us/podcast/x/id1?i=2",
      html:
        '<script type="application/ld+json">' +
        '{"@type":"PodcastEpisode","partOfSeries":{"name":"The Daily"}}' +
        "</script>",
    },
  ])("reads the podcast name of a $host page", async ({ url, html }) => {
    const parser = new PodcastParser(TEMPLATE);

    const podcast = await parser.loadPodcast(parseHTML(html), url);

    expect(podcast.podcastName).toBe("The Daily");
  });

  it.each([
    ["a page without podcast name", ogTags("property")],
    [
      "a page with invalid JSON-LD",
      '<script type="application/ld+json">{invalid</script>',
    ],
    [
      "a spotify description without separator",
      '<meta property="og:description" content="Desc">',
    ],
  ])("leaves the podcast name empty for %s", async (_case, html) => {
    const parser = new PodcastParser(TEMPLATE);

    const podcast = await parser.loadPodcast(
      parseHTML(html),
      "https://open.spotify.com/episode/1",
    );

    expect(podcast.podcastName).toBe("");
  });
});

describe("getPodcastNote", () => {
  it("fills the template with the loaded page", async () => {
    // given
    vi.mocked(request).mockResolvedValue(`<head>${ogTags("name")}</head>`);
    const parser = new PodcastParser(TEMPLATE);

    // when
    const note = await parser.getPodcastNote("https://overcast.fm/+abc");

    // then
    expect(request).toHaveBeenCalledWith({
      url: "https://overcast.fm/+abc",
      method: "GET",
    });
    expect(note.content).toBe(
      "# Title\nDesc\nhttps://img/cover.jpg\nhttps://overcast.fm/+abc",
    );
  });

  it("returns an empty note when the request fails", async () => {
    // given
    vi.mocked(request).mockRejectedValue(new Error("offline"));
    const parser = new PodcastParser(TEMPLATE);

    // when
    const note = await parser.getPodcastNote("https://overcast.fm/+abc");

    // then
    expect(note).toEqual({ title: "", podcastName: "", content: "" });
  });
});

describe("loadPodcast state", () => {
  it("does not carry show notes over to the next podcast", async () => {
    // given
    const parser = new PodcastParser(TEMPLATE);
    await parser.loadPodcast(
      parseHTML(
        '<div class="co-supertop-castro-show-notes"><p>Castro Notes</p></div>',
      ),
      "https://castro.fm/episode/1",
    );

    // when
    const podcast = await parser.loadPodcast(
      parseHTML(ogTags("name")),
      "https://overcast.fm/+abc",
    );

    // then
    expect(podcast.showNotes).toBe("");
  });

  it("does not change the default podcast", async () => {
    // given
    const parser = new PodcastParser(TEMPLATE);

    // when
    await parser.loadPodcast(parseHTML(ogTags("name")), "https://overcast.fm/+abc");

    // then
    expect(DEFAULT_PODCAST.title).toBe("Title not found");
    expect(DEFAULT_PODCAST.url).toBe("");
  });
});
