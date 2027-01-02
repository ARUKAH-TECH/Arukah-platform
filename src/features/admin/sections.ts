// Every Admin section in one place: the header menus and the dashboard's
// two dropdowns are all built from this list, so they always match.

export type AdminSection = { title: string; description: string; href: string };
export type AdminGroup = { id: string; icon: string; title: string; sections: AdminSection[]; upcoming?: string[] };

export type AdminArea = { id: "education" | "business"; icon: string; title: string; short: string; groups: AdminGroup[] };

// Two dashboards (owner, 17 Dec 2026): Education & Ministry on the left,
// Business on the right. Each opens as a dropdown of its sections.
export const ADMIN_AREAS: AdminArea[] = [
  {
    id: "education",
    icon: "🎓",
    title: "Education & Ministry",
    short: "Education & Ministry",
    groups: [
    {
      id: "zec",
      icon: "📝",
      title: "ZIVA EXAMINATION CONSULT",
      sections: [
        { title: "Open ZEC", description: "Codes, examinations, marking and results. Everything else is in the ZEC \"More\" menu.", href: "/admin/zec" },
        { title: "Teacher submissions", description: "Papers and marking schemes from teachers, waiting for your review.", href: "/admin/zec/submissions" },
        { title: "Competitions", description: "Schools quiz, church Bible quiz and other events: add one, get its private link and QR code, and see who registered.", href: "/admin/quiz" },
      ],
    },
    {
      id: "students-portal",
      icon: "🎓",
      title: "ZIVA Special Classes",
      sections: [
        { title: "Students Portal", description: "Learners and parents: codes, scores, terminal reports, bills, online tasks and notices.", href: "/admin/students" },
      ],
    },
    {
      id: "programmes",
      icon: "🎓",
      title: "Online programmes",
      sections: [
        { title: "Programmes", description: "Online classes and events: dates, platform, places, free or paid, joining details.", href: "/admin/programmes" },
        { title: "Nursing class", description: "Free Saturday Zoom class: number of students, most needed subjects, courses and schools.", href: "/admin/nursing-class" },
      ],
    },
    {
      id: "learning",
      icon: "📚",
      title: "ZIVA Learning",
      sections: [
        { title: "Literacy comments", description: "Comments and suggestions from learn.zivarukah.com, to approve and reply to.", href: "/admin/literacy-comments" },
      ],
    },
    {
      id: "ministry",
      icon: "🙏",
      title: "Ministry",
      sections: [
        { title: "Bible app", description: "Daily devotionals and Bible studies with quizzes for zivarukah.com/bible.", href: "/admin/bible" },
        { title: "Ministry outreach", description: "Hospital, prison, street, community and crusade outreach reports.", href: "/admin/outreach" },
      ],
    },
    ],
  },
  {
    id: "business",
    icon: "💼",
    title: "Business",
    short: "Business",
    groups: [
    {
      id: "shop",
      icon: "🛍️",
      title: "ARUKAH CLASSIC",
      sections: [
        { title: "ARUKAH CLASSIC shop", description: "Shop orders, custom requests, products, stock and monthly sales.", href: "/admin/shop" },
      ],
    },
    {
      id: "books",
      icon: "📖",
      title: "ZIVARUKAH BOOKS",
      sections: [
        { title: "Books", description: "Add books with covers, prices per format and a free sample.", href: "/admin/books" },
        { title: "Book orders", description: "Orders from the books basket: payment, printing and delivery.", href: "/admin/book-orders" },
      ],
    },
    {
      id: "money",
      icon: "💳",
      title: "Payments & adverts",
      sections: [
        { title: "Payments", description: "Gifts and payments received through Paystack.", href: "/admin/payments" },
        { title: "Adverts", description: "Approve or reject advert requests, set their dates, and record payment.", href: "/admin/adverts" },
      ],
    },
    {
      id: "messages",
      icon: "📥",
      title: "Messages & visitors",
      sections: [
        { title: "Inbox", description: "Messages from the Contact page and the Ministry response form.", href: "/admin/inbox" },
        { title: "Visitors", description: "Most viewed pages, where visitors come from, and the busiest day.", href: "/admin/visitors" },
      ],
    },
    {
      id: "content",
      icon: "📝",
      title: "Website content",
      sections: [
        { title: "Articles", description: "Write, preview, publish and unpublish articles and blog posts.", href: "/admin/articles" },
        { title: "Projects", description: "Create, schedule, publish and archive projects, and choose where they appear.", href: "/admin/projects" },
        { title: "Media library", description: "Upload photos and add YouTube or TikTok links, then attach them to projects.", href: "/admin/media" },
        { title: "Gallery", description: "Photos of your work, shown in an “Our work” section on a chosen page.", href: "/admin/gallery" },
        { title: "Announcements", description: "Banners at the top of chosen pages, with optional start and end times.", href: "/admin/announcements" },
        { title: "Page text", description: "Change the headings and wording on the website's pages.", href: "/admin/pages" },
      ],
    },
    ],
  },
];

/** Every group, both dashboards together. */
export const ADMIN_GROUPS: AdminGroup[] = ADMIN_AREAS.flatMap((a) => a.groups);
