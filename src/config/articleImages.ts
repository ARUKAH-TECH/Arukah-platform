// Cover pictures for articles that are kept with the website (public/works/articles/),
// added by the developer when the owner sends them in chat. An image uploaded
// in Admin → Articles always takes priority.

export interface StaticArticleImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

const IMAGES: Record<string, StaticArticleImage> = {
  "free-creative-arts-lessons-ghana": {
    url: "/works/articles/free-creative-arts-lessons-ghana.webp",
    alt: "Free Creative Arts lessons for Primary 1 to JHS 3 in Ghana on ZIVA Learning: children drawing, modelling and painting",
    width: 1536,
    height: 1024,
  },
  "how-to-read-the-bible-daily": {
    url: "/works/articles/how-to-read-the-bible-daily.webp",
    alt: "How to Read the Bible Daily: a simple 15-minute plan, with an open Bible on a desk (R.O.M Bible Guide)",
    width: 1536,
    height: 1024,
  },
  "why-bece-candidates-must-solve-more-questions": {
    url: "/works/articles/why-bece-candidates-must-solve-more-questions.webp",
    alt: "JHS learners in Ghana practising BECE questions with a teacher, beside a laptop showing ZIVA Examination Consult (ZEC)",
    width: 1600,
    height: 900,
  },
};

export const articleImage = (slug: string) => IMAGES[slug] ?? null;
