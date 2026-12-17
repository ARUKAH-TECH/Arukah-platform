// The founder and the meaning of the name — shared by the About page, the
// home page and book pages, and given to search engines as structured data
// (schema.org) so Google/Bing can connect the brand, the founder and the books.
// Everything here is public information the founder chose to publish.

import { socialLinks } from "@/config/social";

export const FOUNDER = {
  name: "Shepherd Justice Sarpong Oduro",
  legalName: "Sarpong Oduro Justice",
  alternateNames: ["Sarpong Oduro Justice", "Justice Sarpong Oduro", "Shepherd Justice Sarpong"],
  title: "Founder and Leader of ZIVARUKAH and Repent Online Ministries",
  photo: { src: "/branding/founder/shepherd-justice-sarpong-oduro.webp", width: 655, height: 826 },
  location: { region: "Ashanti Region", country: "GH" },
};

/** One sentence used in search descriptions. */
export const NAME_MEANING_SHORT = "ZIVARUKAH means “God's light brings total restoration”, a name joining the Hebrew words ZIVA (light of God) and ARUKAH (healing, total restoration).";

export const ORG_DESCRIPTION =
  "ZIVARUKAH, from the Hebrew ZIVA (light of God) and ARUKAH (total restoration), is a Ghanaian brand founded and led by Shepherd Justice Sarpong Oduro. " +
  "It brings God's light and restoration to people spiritually and physically through ARUKAH TECH, ARUKAH CLASSIC, ZIVA Special Classes, the ZIVA Learning app, ZIVARUKAH BOOKS and Repent Online Ministries, with its free R.O.M Bible Guide.";

/** The ZIVA… and ARUKAH… branches, each tied to ZIVARUKAH in search data. */
export const BRANCHES = [
  { name: "ARUKAH TECH", alt: "Arukah Tech by ZIVARUKAH", path: "/tech", type: "Organization", description: "ARUKAH TECH, the technology branch of ZIVARUKAH: websites, software and management systems in Ghana." },
  { name: "ARUKAH CLASSIC", alt: "Arukah Classic by ZIVARUKAH (formerly ARUKAH WEAR)", path: "/classic", type: "Organization", description: "ARUKAH CLASSIC, the shop of ZIVARUKAH: Ghana-made slippers, boutique clothes, custom cups and flasks, T-shirts, key holders, picture frames, packaging boxes and customised poly bags." },
  { name: "ZIVA Special Classes", alt: "ZIVA Classes by ZIVARUKAH", path: "/ziva", type: "EducationalOrganization", description: "ZIVA Special Classes, the education branch of ZIVARUKAH: extra classes from Primary 1 to SHS 3, at home or online." },
  { name: "ZIVA Learning", alt: "ZIVA Literacy (old name)", path: "/literacy", type: "EducationalOrganization", description: "ZIVA Learning (formerly ZIVA Literacy), the free learning app by ZIVARUKAH for KG to JHS learners in Ghana (learn.zivarukah.com)." },
  { name: "ZIVARUKAH BOOKS", alt: "Zivarukah Books", path: "/books", type: "Organization", description: "ZIVARUKAH BOOKS: books by Shepherd Justice Sarpong Oduro, to read online, download or order in print." },
  { name: "Repent Online Ministries", alt: "Repent Online Ministries by ZIVARUKAH", path: "/ministry", type: "Organization", description: "Repent Online Ministries, the ministry of ZIVARUKAH led by Shepherd Justice Sarpong Oduro." },
  { name: "R.O.M Bible Guide", alt: "Repent Online Ministries Bible Guide", path: "/bible", type: "Organization", description: "R.O.M Bible Guide by Repent Online Ministries: the free online Bible (KJV and other versions) with daily devotionals, Bible studies with quizzes, and answers to Bible questions with scriptures. Led by Shepherd Justice Sarpong Oduro." },
] as const;

/** schema.org Person for the founder. */
export function founderLd(site: string) {
  const base = site.replace(/\/$/, "");
  return {
    "@type": "Person",
    "@id": `${base}/#founder`,
    name: FOUNDER.name,
    alternateName: FOUNDER.alternateNames,
    honorificPrefix: "Shepherd",
    givenName: "Justice",
    familyName: "Sarpong Oduro",
    jobTitle: "Founder and Leader",
    description:
      "Ghanaian minister, teacher, author and entrepreneur; founder and leader of ZIVARUKAH and Repent Online Ministries. Author of The Wicked and Unforgiving Student.",
    image: `${base}${FOUNDER.photo.src}`,
    url: `${base}/about`,
    worksFor: { "@id": `${base}/#organization` },
    homeLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressRegion: FOUNDER.location.region,
        addressCountry: FOUNDER.location.country,
      },
    },
    knowsAbout: ["Christian ministry", "Bible teaching", "Bible study", "Daily devotionals", "Evangelism", "Teaching", "Literacy", "Software", "Slipper making", "Writing"],
    // Only real profile pages (search-result and chat links are left out).
    sameAs: socialLinks.map((link) => link.href).filter((href) => !href.includes("/search/") && !href.includes("wa.me")),
  };
}
