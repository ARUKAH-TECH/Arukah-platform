import type { MetadataRoute } from "next";
import { getPublicProjects } from "@/db/projects";
import { getPublicOutreaches } from "@/db/outreaches";
import { getPublishedBooks } from "@/db/books";
import { allArticleSlugs } from "@/db/articles";
import { getPublicProgrammes } from "@/db/programmes";
import { BIBLE_BOOKS } from "@/config/bibleBooks";
import { listDevotionals, listSeries } from "@/db/bible";
import { createPublicClient } from "@/lib/supabase/public";
import { getVideos } from "@/server/videos";
import { getShopProducts } from "@/db/shop";

// SITE_URL must be set to the real production domain before deploying —
// otherwise the sitemap ships localhost URLs. See docs/ENVIRONMENT.md.
const baseUrl = process.env.SITE_URL || "http://localhost:3000";

const routes = ["", "/about", "/tech", "/classic", "/classic/order", "/ziva", "/books", "/projects", "/ministry", "/ministry/outreach", "/ministry/support", "/contact", "/advertise", "/articles", "/literacy", "/programmes", "/terms", "/refunds", "/bible", "/bible/books", "/bible/devotionals", "/bible/studies", "/bible/topics", "/videos",
  // ZEC public pages (learner dashboards, exams and admin stay hidden from search engines).
  "/zec", "/zec/signin", "/zec/register", "/zec/teacher", "/zec/teacher/apply", "/zec/teacher/policy", "/zec/policies",
  "/zec/policies/quality", "/zec/policies/terms", "/zec/policies/exam-rules", "/zec/verify", "/zec/join",
  // The subscription policy is added from 1 May 2027, when fees are announced.
  ...(Date.now() >= Date.UTC(2027, 4, 1) ? ["/zec/policies/subscription"] : [])];

// Refreshed at most every hour, and immediately after an admin edit
// (the CMS actions revalidate /sitemap.xml).
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: route === "" ? 1 : 0.7,
  }));

  // Only published, currently visible projects (Row Level Security hides
  // the rest). On a database error this is an empty list, never a failure.
  const projects = await getPublicProjects(undefined, 500);
  const projectPages: MetadataRoute.Sitemap = projects.map((project) => ({
    url: `${baseUrl}/projects/${project.slug}`,
    lastModified: project.publishAt ? new Date(project.publishAt) : new Date(),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const videoPages: MetadataRoute.Sitemap = (await getVideos().catch(() => []))
    .filter((v) => v.embedUrl)
    .map((v) => ({ url: `${baseUrl}/videos/${v.key}`, lastModified: v.published ? new Date(v.published) : new Date(), changeFrequency: "yearly" as const, priority: 0.5 }));

  // ARUKAH CLASSIC products that are on show (each has its own page).
  const shopPages: MetadataRoute.Sitemap = (await getShopProducts()).map((p) => ({
    url: `${baseUrl}/classic/p/${p.id}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const outreaches = await getPublicOutreaches(500);
  const outreachPages: MetadataRoute.Sitemap = outreaches.map((outreach) => ({
    url: `${baseUrl}/ministry/outreach/${outreach.slug}`,
    lastModified: outreach.date ? new Date(`${outreach.date}T00:00:00Z`) : new Date(),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const books = await getPublishedBooks();
  const bookPages: MetadataRoute.Sitemap = books.map((book) => ({
    url: `${baseUrl}/books/${book.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const articles = await allArticleSlugs();
  const articlePages: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${baseUrl}/articles/${article.slug}`,
    lastModified: new Date(article.updated_at),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const programmes = await getPublicProgrammes();
  const programmePages: MetadataRoute.Sitemap = programmes
    .filter((p) => p.status !== "cancelled")
    .map((p) => ({ url: `${baseUrl}/programmes/${p.slug}`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.6 }));

  // The Bible: every book and chapter, plus devotionals and studies.
  const biblePages: MetadataRoute.Sitemap = BIBLE_BOOKS.flatMap((b) => [
    { url: `${baseUrl}/bible/${b.slug}`, changeFrequency: "yearly" as const, priority: 0.4 },
    ...Array.from({ length: b.chapters }, (_, i) => ({ url: `${baseUrl}/bible/${b.slug}/${i + 1}`, changeFrequency: "yearly" as const, priority: 0.4 })),
  ]);
  const [devotionals, series] = await Promise.all([listDevotionals(400), listSeries()]);
  const devotionalPages: MetadataRoute.Sitemap = devotionals.map((d) => ({ url: `${baseUrl}/bible/devotionals/${d.day}`, lastModified: new Date(`${d.day}T00:00:00Z`), changeFrequency: "yearly", priority: 0.5 }));
  const studyPages: MetadataRoute.Sitemap = series.flatMap((s) => [
    { url: `${baseUrl}/bible/studies/${s.slug}`, changeFrequency: "monthly" as const, priority: 0.6 },
    ...Array.from({ length: s.lessonCount }, (_, i) => ({ url: `${baseUrl}/bible/studies/${s.slug}/${i + 1}`, changeFrequency: "monthly" as const, priority: 0.5 })),
  ]);

  // Researched topics and answered questions ("What the Bible says about forgiveness").
  let researched: MetadataRoute.Sitemap = [];
  try {
    const client = createPublicClient();
    const [{ data: topics }, { data: questions }, { data: studies }] = await Promise.all([
      client.from("bible_topics").select("topic").limit(2000),
      client.from("bible_questions").select("question").limit(2000),
      client.from("bible_topic_studies").select("topic").not("data->explain", "is", null).limit(2000),
    ]);
    researched = [...(topics ?? []).map((r) => r.topic as string), ...(questions ?? []).map((r) => r.question as string)].map((q) => ({
      url: `${baseUrl}/bible/topics?q=${encodeURIComponent(q)}`,
      changeFrequency: "yearly" as const,
      priority: 0.5,
    }));
    researched.push(...(studies ?? []).map((r) => ({ url: `${baseUrl}/bible/studies/topic?q=${encodeURIComponent(r.topic as string)}`, changeFrequency: "yearly" as const, priority: 0.5 })));
  } catch {
    // the rest of the sitemap still works
  }

  return [...pages, ...shopPages, ...videoPages, ...projectPages, ...outreachPages, ...bookPages, ...articlePages, ...programmePages, ...biblePages, ...devotionalPages, ...studyPages, ...researched];
}
